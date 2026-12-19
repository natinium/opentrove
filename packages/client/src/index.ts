/**
 * @opentrove/client — the fully typed SDK for the OpenTrove REST API v1.
 *
 * The client is framework-agnostic and fetch-based: it runs unchanged in
 * browsers, Node (>= 20), and React Native, and never imports Next.js or
 * any server-only module. Every method unwraps the standard response
 * envelope (`{ data, meta? }`) and resolves to its `data` payload; every
 * failure — server error envelopes, non-envelope HTTP errors, timeouts,
 * aborts, and network faults — rejects with a single
 * {@link OpenTroveClientError}.
 *
 * ```ts
 * import { createOpenTroveClient } from "@opentrove/client";
 *
 * const client = createOpenTroveClient({
 *   baseUrl: "https://opentrove-web.vercel.app",
 *   apiKey: "ot_live_...",
 * });
 *
 * const page = await client.listings.searchPage({ q: "macbook", limit: 20 });
 * for (const item of page.items) {
 *   console.log(item.title, item.priceCents);
 * }
 * ```
 */

import { createTransport, DEFAULT_TIMEOUT_MS, type Transport } from "./http";
import {
  type AdminNamespace,
  type AnnouncementsNamespace,
  type CategoriesNamespace,
  type ConversationsNamespace,
  type CurrenciesNamespace,
  createAdminNamespace,
  createAnnouncementsNamespace,
  createCategoriesNamespace,
  createConversationsNamespace,
  createCurrenciesNamespace,
  createFavoritesNamespace,
  createListingsNamespace,
  createLocationsNamespace,
  createMeNamespace,
  createPluginsNamespace,
  type FavoritesNamespace,
  type ListingsNamespace,
  type LocationsNamespace,
  type MeNamespace,
  type PluginsNamespace,
} from "./namespaces";
import type { FetchLike, HttpMethod, RequestCredentials } from "./types";

export type { OpenTroveClientErrorCode } from "./error";
export { isOpenTroveClientError, OpenTroveClientError } from "./error";
export type { Envelope } from "./http";
export { DEFAULT_TIMEOUT_MS } from "./http";
export type * from "./types";

/** Options accepted by {@link createOpenTroveClient}. */
export interface CreateOpenTroveClientOptions {
  /**
   * Base URL of an OpenTrove deployment, e.g.
   * `https://opentrove-web.vercel.app`. Trailing slashes are normalized
   * away; the SDK appends `/api/v1` for every request.
   */
  baseUrl: string;
  /**
   * Scoped API key (Better Auth `apiKey()` plugin), sent as the `x-api-key`
   * header. Server-side permission scoping applies.
   */
  apiKey?: string;
  /** Session bearer token, sent as `Authorization: Bearer <token>`. */
  bearerToken?: string;
  /**
   * Extra static headers applied to every request. Auth headers derived
   * from `apiKey`/`bearerToken` win when both set the same header.
   */
  headers?: Record<string, string>;
  /** `RequestCredentials` forwarded to fetch (e.g. `"include"` for cookies). */
  credentials?: RequestCredentials;
  /**
   * Custom fetch implementation. Defaults to `globalThis.fetch`; pass an
   * explicit instance for tests, undici, or React Native polyfills.
   */
  fetch?: FetchLike;
  /**
   * Request timeout in milliseconds (default 15 000, enforced via
   * `AbortSignal.timeout` combined with any per-request signal). Pass `0`
   * to disable timeouts entirely.
   */
  timeoutMs?: number;
}

/** The typed SDK surface — one namespace per API area. */
export interface OpenTroveClient {
  /** Normalized base URL (no trailing slash) all requests are rooted at. */
  readonly baseUrl: string;
  /** The API major version this SDK speaks. */
  readonly apiVersion: "v1";
  /** Storefront listings: search, detail, CRUD, boosts, reports. */
  readonly listings: ListingsNamespace;
  /** Public category catalog. */
  readonly categories: CategoriesNamespace;
  /** Public marketplace locations. */
  readonly locations: LocationsNamespace;
  /** Supported currencies with conversion rates. */
  readonly currencies: CurrenciesNamespace;
  /** The live storefront announcement. */
  readonly announcements: AnnouncementsNamespace;
  /** Saved listings for the authenticated buyer. */
  readonly favorites: FavoritesNamespace;
  /** Buyer/seller messaging threads. */
  readonly conversations: ConversationsNamespace;
  /** The authenticated actor's profile and preferences. */
  readonly me: MeNamespace;
  /** Admin operations surface (requires an admin/moderator actor). */
  readonly admin: AdminNamespace;
  /** Escape hatch for plugin-registered endpoints. */
  readonly plugins: PluginsNamespace;
  /**
   * Low-level escape hatch: performs an arbitrary request against
   * `/api/v1` and resolves to the envelope's `data` payload.
   *
   * @param method - HTTP method for the request.
   * @param path - Path relative to `/api/v1` (e.g. `/listings`).
   * @param options - Optional `query`, JSON `body`, and abort `signal`.
   */
  request<TData = unknown>(
    method: HttpMethod,
    path: string,
    options?: ClientRequestOptions,
  ): Promise<TData>;
}

/** Per-request options for {@link OpenTroveClient.request}. */
export interface ClientRequestOptions {
  /** Query parameters; `undefined`/`null` entries are skipped. */
  query?: Record<string, string | number | boolean | object | null | undefined>;
  /** JSON-serializable request body (`content-type` is set automatically). */
  body?: unknown;
  /** Caller-controlled abort signal, combined with the timeout signal. */
  signal?: AbortSignal;
}

/**
 * Creates a typed OpenTrove API client bound to `/api/v1`.
 *
 * Configuration is resolved once (headers, credentials, fetch, timeout) and
 * reused by every call. All validation is performed server-side; the SDK
 * stays a thin, strongly-typed transport.
 */
export function createOpenTroveClient(options: CreateOpenTroveClientOptions): OpenTroveClient {
  const { baseUrl } = options;
  if (baseUrl === undefined || baseUrl === null) {
    throw new Error("createOpenTroveClient requires a baseUrl");
  }
  // An empty string is a valid same-origin base: every request URL stays
  // relative (`/api/v1/...`), which is exactly what a co-located Next.js
  // frontend wants (cookies travel, no CORS, no host hardcoding).
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  // `globalThis.fetch` must be bound: browsers throw "Illegal invocation"
  // when it is invoked later without the window receiver.
  const fetchImpl = (options.fetch ?? globalThis.fetch).bind(globalThis);
  if (typeof fetchImpl !== "function") {
    throw new Error(
      "createOpenTroveClient requires a fetch implementation: no global fetch was found in this runtime, pass one via the `fetch` option",
    );
  }

  const headers: Record<string, string> = {
    accept: "application/json",
    ...(options.headers ?? {}),
  };
  if (options.apiKey !== undefined) {
    headers["x-api-key"] = options.apiKey;
  }
  if (options.bearerToken !== undefined) {
    headers.authorization = `Bearer ${options.bearerToken}`;
  }

  const transport: Transport = createTransport({
    apiRoot: `${normalizedBaseUrl}/api/v1`,
    headers,
    credentials: options.credentials,
    fetchImpl,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  });

  return {
    baseUrl: normalizedBaseUrl,
    apiVersion: "v1",
    listings: createListingsNamespace(transport),
    categories: createCategoriesNamespace(transport),
    locations: createLocationsNamespace(transport),
    currencies: createCurrenciesNamespace(transport),
    announcements: createAnnouncementsNamespace(transport),
    favorites: createFavoritesNamespace(transport),
    conversations: createConversationsNamespace(transport),
    me: createMeNamespace(transport),
    admin: createAdminNamespace(transport),
    plugins: createPluginsNamespace(transport),
    request: <TData>(
      method: HttpMethod,
      path: string,
      requestOptions?: ClientRequestOptions,
    ): Promise<TData> =>
      transport.request<TData>(method, path, requestOptions).then((envelope) => envelope.data),
  };
}
