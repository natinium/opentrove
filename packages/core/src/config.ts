/**
 * Declarative OpenTrove configuration (Better-Auth-inspired): one
 * `defineOpenTroveConfig({ db, brand, storage, plugins })` call wires the
 * database, storage provider, plugin registry, hook runners, endpoint
 * router, MCP tool collector, and the domain services.
 */
import type { OpenTroveDatabase } from "@opentrove/db";
import type { OpenTroveCurrency } from "./brand";
import { convertCurrency, DEFAULT_CURRENCY_RATES, formatOpenTrovePrice } from "./currency";
import { OpenTroveError } from "./errors";
import {
  announcementsPlugin,
  featuredBoostsPlugin,
  type HookRunners,
  type ListingHookMutation,
  type OpenTrovePlugin,
  type PluginEndpointDef,
  type PluginEndpointResult,
  type PluginMcpToolDef,
  type RegisteredPlugin,
  trustEnginePlugin,
  webhooksPlugin,
} from "./plugins/index";
import {
  type CategoryView,
  type CategoryWithSchema,
  getCategoryBySlug,
  listCategories,
} from "./services/categories";
import {
  type CreateListingInput,
  type CreateListingResult,
  createListing,
} from "./services/listings";
import {
  decideModeration,
  type ModerationAction,
  type ModerationDecisionResult,
  openModerationQueue,
  type SubmitReportInput,
  submitReport,
} from "./services/moderation";
import { type SearchInput, type SearchResult, searchListings } from "./services/search";
import type { StorageProvider } from "./storage";
import { InMemoryStorageProvider } from "./storage";

export interface OpenTroveBrandOptions {
  name: string;
  tagline: string;
  defaultCurrency: OpenTroveCurrency;
  supportedCurrencies: readonly OpenTroveCurrency[];
}

export interface OpenTroveStorageOptions {
  provider?: StorageProvider;
}

export interface OpenTroveCurrencyOptions {
  /** Deterministic USD-per-unit rate table (defaults: `DEFAULT_CURRENCY_RATES`). */
  rates?: Record<OpenTroveCurrency, number>;
}

/** Options accepted by `defineOpenTroveConfig`. */
export interface OpenTroveOptions {
  /** Drizzle database from `@opentrove/db` (`getDb()` or `createDb`). */
  db: OpenTroveDatabase;
  brand: OpenTroveBrandOptions;
  storage?: OpenTroveStorageOptions;
  currency?: OpenTroveCurrencyOptions;
  plugins?: OpenTrovePlugin[];
}

/** A registered plugin endpoint with its owning plugin id. */
export interface RegisteredEndpoint {
  pluginId: string;
  def: PluginEndpointDef;
}

/** Plugin endpoint router with programmatic invocation. */
export interface PluginEndpointRouter {
  list(): Array<{
    pluginId: string;
    method: string;
    path: string;
    adminOnly: boolean;
    summary?: string;
  }>;
  invoke(
    pluginId: string,
    method: string,
    path: string,
    payload?: {
      params?: Record<string, string>;
      query?: Record<string, string | string[] | undefined>;
      body?: unknown;
      role?: "user" | "admin";
      actorId?: string | null;
    },
  ): Promise<PluginEndpointResult>;
}

/** MCP tool collector for Phase 6. */
export interface McpToolCollector {
  list(): Array<PluginMcpToolDef & { pluginId: string }>;
  get(name: string): (PluginMcpToolDef & { pluginId: string }) | undefined;
  invoke(
    name: string,
    input: unknown,
    ctx?: { role?: "user" | "admin"; actorId?: string | null },
  ): Promise<unknown>;
}

/** Domain services exposed on the initialized instance. */
export interface OpenTroveServices {
  listings: {
    create(input: CreateListingInput, options: { sellerId: string }): Promise<CreateListingResult>;
  };
  moderation: {
    decide(input: ModerationDecisionInputService): Promise<ModerationDecisionResult>;
    submitReport(input: SubmitReportInput): Promise<import("@opentrove/db").Report>;
    openQueue(limit?: number): Promise<import("@opentrove/db").Listing[]>;
  };
  categories: {
    list(): Promise<CategoryView[]>;
    bySlug(slug: string): Promise<CategoryWithSchema | null>;
  };
  search: {
    run(input: SearchInput): Promise<SearchResult>;
  };
  currency: {
    rates: Record<OpenTroveCurrency, number>;
    convert(usdCents: number, target: OpenTroveCurrency): number;
    format(usdCents: number, currency: OpenTroveCurrency, suffix?: string): string;
  };
}

interface ModerationDecisionInputService {
  listingId: string;
  action: ModerationAction;
  moderatorId?: string | null;
  note?: string;
}

/** The initialized OpenTrove instance returned by `defineOpenTroveConfig`. */
export interface OpenTroveInstance {
  brand: OpenTroveBrandOptions;
  storage: StorageProvider;
  config: OpenTroveOptions & { required: true };
  /** Plugin registry keyed by plugin id (registration order preserved). */
  plugins: Map<string, RegisteredPlugin>;
  hooks: HookRunners;
  endpoints: PluginEndpointRouter;
  mcpTools: McpToolCollector;
  services: OpenTroveServices;
}

/** The four flagship plugins enabled by default. */
export function defaultOpenTrovePlugins(): OpenTrovePlugin[] {
  return [
    trustEnginePlugin(),
    featuredBoostsPlugin(),
    announcementsPlugin(),
    webhooksPlugin({ signingAlgorithm: "hmac-sha256" }),
  ];
}

/**
 * Declares and initializes an OpenTrove instance:
 *
 * ```ts
 * const opentrove = defineOpenTroveConfig({
 *   db: getDb(),
 *   brand: { name: "OpenTrove", tagline: "…", defaultCurrency: "USD", supportedCurrencies: ["USD", "ETB", "EUR", "GBP"] },
 *   plugins: [trustEnginePlugin(), announcementsPlugin()],
 * });
 * ```
 */
export function defineOpenTroveConfig(options: OpenTroveOptions): OpenTroveInstance {
  if (!options.db) {
    throw OpenTroveError.validation("defineOpenTroveConfig requires a db instance");
  }
  if (!options.brand?.name) {
    throw OpenTroveError.validation("defineOpenTroveConfig requires brand.name");
  }

  const db = options.db;
  const storage = options.storage?.provider ?? new InMemoryStorageProvider();
  const rates = options.currency?.rates ?? DEFAULT_CURRENCY_RATES;

  // Plugin registry (unique ids, registration order).
  const plugins = new Map<string, RegisteredPlugin>();
  const seenPluginIds = new Set<string>();
  const register = (plugin: OpenTrovePlugin): void => {
    if (!plugin.id || !plugin.version) {
      throw OpenTroveError.validation("Plugins require an id and a version");
    }
    if (seenPluginIds.has(plugin.id)) {
      throw OpenTroveError.validation(`Duplicate plugin id "${plugin.id}"`);
    }
    seenPluginIds.add(plugin.id);
    plugins.set(plugin.id, { plugin, index: plugins.size });
  };
  const pluginList = options.plugins ?? defaultOpenTrovePlugins();
  for (const plugin of pluginList) {
    register(plugin);
  }

  // Hook runners: execute every registered plugin hook in order.
  const hooks: HookRunners = {
    async beforeListingCreate(ctx) {
      const mutations: Array<ListingHookMutation | undefined> = [];
      for (const { plugin } of plugins.values()) {
        if (plugin.hooks?.beforeListingCreate) {
          mutations.push(await plugin.hooks.beforeListingCreate(ctx));
        }
      }
      return mutations.filter((m): m is ListingHookMutation => m !== undefined && m !== null);
    },
    async afterListingCreate(ctx) {
      for (const { plugin } of plugins.values()) {
        await plugin.hooks?.afterListingCreate?.(ctx);
      }
    },
    async beforeModerationDecision(ctx) {
      for (const { plugin } of plugins.values()) {
        await plugin.hooks?.beforeModerationDecision?.(ctx);
      }
    },
    async afterModerationDecision(ctx) {
      for (const { plugin } of plugins.values()) {
        await plugin.hooks?.afterModerationDecision?.(ctx);
      }
    },
    async onReportSubmitted(ctx) {
      for (const { plugin } of plugins.values()) {
        await plugin.hooks?.onReportSubmitted?.(ctx);
      }
    },
    async onBoostPaid(ctx) {
      for (const { plugin } of plugins.values()) {
        await plugin.hooks?.onBoostPaid?.(ctx);
      }
    },
    async afterKycVerified(ctx) {
      for (const { plugin } of plugins.values()) {
        await plugin.hooks?.afterKycVerified?.(ctx);
      }
    },
  };

  // Endpoint router with role enforcement.
  const endpoints: PluginEndpointRouter = {
    list() {
      const entries: ReturnType<PluginEndpointRouter["list"]> = [];
      for (const { plugin } of plugins.values()) {
        for (const def of Object.values(plugin.endpoints ?? {})) {
          entries.push({
            pluginId: plugin.id,
            method: def.method,
            path: def.path,
            adminOnly: def.adminOnly ?? false,
            summary: def.summary,
          });
        }
      }
      return entries;
    },
    async invoke(pluginId, method, path, payload = {}) {
      const { plugin } = plugins.get(pluginId) ?? {};
      if (!plugin) {
        throw OpenTroveError.notFound(`Plugin "${pluginId}" is not registered`);
      }
      const def = Object.values(plugin.endpoints ?? {}).find(
        (candidate) => candidate.method === method && candidate.path === path,
      );
      if (!def) {
        throw OpenTroveError.notFound(
          `Endpoint ${method} ${path} not found on plugin "${pluginId}"`,
        );
      }
      const role = payload.role ?? "user";
      if (def.adminOnly && role !== "admin") {
        throw OpenTroveError.forbidden(
          `Endpoint ${method} ${pluginId}${path} requires the admin role`,
        );
      }
      return def.handler({
        db,
        params: payload.params ?? {},
        query: payload.query ?? {},
        body: payload.body,
        role,
        actorId: payload.actorId ?? null,
        hooks,
      });
    },
  };

  // MCP tool collector with role enforcement.
  const mcpTools: McpToolCollector = {
    list() {
      const tools: Array<PluginMcpToolDef & { pluginId: string }> = [];
      for (const { plugin } of plugins.values()) {
        for (const tool of plugin.mcpTools ?? []) {
          tools.push({ ...tool, pluginId: plugin.id });
        }
      }
      return tools;
    },
    get(name) {
      return this.list().find((tool) => tool.name === name);
    },
    async invoke(name, input, ctx = {}) {
      const tool = this.get(name);
      if (!tool) {
        throw OpenTroveError.notFound(`MCP tool "${name}" is not registered`);
      }
      const role = ctx.role ?? "user";
      const allowed = tool.roles ?? ["user", "admin"];
      if (!allowed.includes(role)) {
        throw OpenTroveError.forbidden(`MCP tool "${name}" requires role: ${allowed.join(", ")}`);
      }
      return tool.handler(input, { db, role, actorId: ctx.actorId ?? null });
    },
  };

  const services: OpenTroveServices = {
    listings: {
      create: (input, opts) => createListing(db, hooks, input, opts.sellerId),
    },
    moderation: {
      decide: (input) => decideModeration(db, hooks, input),
      submitReport: (input) => submitReport(db, hooks, input),
      openQueue: (limit) => openModerationQueue(db, limit),
    },
    categories: {
      list: () => listCategories(db),
      bySlug: (slug) => getCategoryBySlug(db, slug),
    },
    search: {
      run: (input) => searchListings(db, input),
    },
    currency: {
      rates,
      convert: (usdCents, target) => convertCurrency(usdCents, target, rates),
      format: (usdCents, currency, suffix = "") =>
        formatOpenTrovePrice(usdCents, currency, suffix, rates),
    },
  };

  return {
    brand: options.brand,
    storage,
    config: { ...options, required: true },
    plugins,
    hooks,
    endpoints,
    mcpTools,
    services,
  };
}
