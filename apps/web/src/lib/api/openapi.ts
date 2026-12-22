/**
 * OpenAPI 3.1 document generator for `/api/v1/*`.
 *
 * Schemas are compiled from the SAME Zod v4 schemas the routes validate
 * with (single source of truth) via `z.toJSONSchema()`. The generator
 * converts Zod's `#/$defs/...` pointers into `#/components/schemas/...`
 * and strips the root `$schema` keyword so the document validates cleanly
 * as an OpenAPI 3.1 Schema Object tree.
 *
 * Auth surfaces: session cookie, `Authorization: Bearer` (session or
 * `ot_`-prefixed API key), and the `x-api-key` header.
 */
import { z } from "zod";
import {
  adminAuditLogsQuerySchema,
  adminCreateCategoryBodySchema,
  adminListingsQuerySchema,
  adminReportsQuerySchema,
  adminSimilarQuerySchema,
  adminTransactionsQuerySchema,
  adminUpdateCategoryBodySchema,
  adminUpdateUserBodySchema,
  adminUsersQuerySchema,
  announcementBodySchema,
  banUserBodySchema,
  boostListingBodySchema,
  categoryImpactQuerySchema,
  createListingBodySchema,
  favoriteBodySchema,
  kycStatusBodySchema,
  LISTING_CONDITIONS,
  moderationAssignBodySchema,
  moderationBatchBodySchema,
  moderationDecisionBodySchema,
  reportListingBodySchema,
  resolveReportBodySchema,
  searchListingsQuerySchema,
  sendMessageBodySchema,
  settingsUpdateBodySchema,
  startConversationBodySchema,
  updateListingBodySchema,
  updateMeBodySchema,
  updatePreferencesBodySchema,
  uploadDeleteBodySchema,
  uploadTokenBodySchema,
  webhookBodySchema,
  webhookUpdateBodySchema,
} from "@/lib/api/schemas";

// ---------------------------------------------------------------------------
// Zod -> JSON Schema component compilation
// ---------------------------------------------------------------------------

type JsonSchema = Record<string, unknown>;

/** Rewrites every `#/$defs/...` pointer to `#/components/schemas/...`. */
function rewriteRefs(node: unknown, rename: (def: string) => string): unknown {
  if (typeof node === "string") {
    return node.startsWith("#/$defs/")
      ? `#/components/schemas/${rename(node.slice("#/$defs/".length))}`
      : node;
  }
  if (Array.isArray(node)) {
    return node.map((entry) => rewriteRefs(entry, rename));
  }
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      out[key] = rewriteRefs(value, rename);
    }
    return out;
  }
  return node;
}

/**
 * Compiles one Zod schema into `components.schemas.<name>`. Shared
 * sub-schemas land as `<name>_<def>` components; the root `$schema`
 * keyword is omitted (required for OpenAPI Schema Objects).
 */
function compileComponent(
  name: string,
  schema: z.ZodType,
  components: Record<string, JsonSchema>,
): string {
  const raw = z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
  }) as JsonSchema;
  const defs = (raw.$defs ?? {}) as Record<string, JsonSchema>;
  const rename = (def: string): string => `${name}_${def}`;
  for (const [defName, defSchema] of Object.entries(defs)) {
    const component = rewriteRefs(defSchema, rename) as JsonSchema;
    delete component.$schema;
    components[`${name}_${defName}`] = component;
  }
  const converted = rewriteRefs(
    (() => {
      const clone = { ...raw };
      delete clone.$defs;
      delete clone.$schema;
      return clone;
    })(),
    rename,
  ) as JsonSchema;
  components[name] = converted;
  return name;
}

/** Builds `parameters: [...]` entries for a query-string Zod object schema. */
function queryParameters(
  name: string,
  schema: z.ZodType,
  components: Record<string, JsonSchema>,
): Array<Record<string, unknown>> {
  compileComponent(name, schema, components);
  const compiled = components[name];
  if (!compiled) {
    return [];
  }
  const properties = (compiled.properties ?? {}) as Record<string, JsonSchema>;
  const required = new Set((compiled.required as string[] | undefined) ?? []);
  return Object.entries(properties).map(([key, property]) => ({
    name: key,
    in: "query",
    required: required.has(key),
    schema: property,
    ...(typeof property.description === "string" ? { description: property.description } : {}),
  }));
}

/** Builds a `requestBody` object referencing the compiled body schema. */
function requestBody(
  name: string,
  schema: z.ZodType,
  components: Record<string, JsonSchema>,
): Record<string, unknown> {
  compileComponent(name, schema, components);
  return {
    required: true,
    content: { "application/json": { schema: { $ref: `#/components/schemas/${name}` } } },
  };
}

function pathParameter(name: string, description: string): Record<string, unknown> {
  return { name, in: "path", required: true, schema: { type: "string" }, description };
}

// ---------------------------------------------------------------------------
// Operation builders
// ---------------------------------------------------------------------------

type AuthMode = "none" | "public" | "required" | "admin";

const SECURITY_ALL = [{ cookieAuth: [] }, { bearerAuth: [] }, { apiKeyAuth: [] }];

interface OperationSpec {
  summary: string;
  tag: string;
  auth: AuthMode;
  query?: { name: string; schema: z.ZodType };
  body?: { name: string; schema: z.ZodType };
  extraParams?: Array<Record<string, unknown>>;
  /** Success status (200 unless the operation creates). */
  successStatus?: number;
}

function operation(
  spec: OperationSpec,
  components: Record<string, JsonSchema>,
): Record<string, unknown> {
  const parameters: Array<Record<string, unknown>> = [];
  if (spec.query) {
    parameters.push(...queryParameters(spec.query.name, spec.query.schema, components));
  }
  if (spec.extraParams) {
    parameters.push(...spec.extraParams);
  }
  return {
    summary: spec.summary,
    tags: [spec.tag],
    ...(spec.auth === "none" ? {} : { security: SECURITY_ALL }),
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(spec.body
      ? { requestBody: requestBody(spec.body.name, spec.body.schema, components) }
      : {}),
    responses: {
      [String(spec.successStatus ?? 200)]: {
        description: spec.successStatus === 201 ? "Created" : "Success",
        content: { "application/json": { schema: { $ref: "#/components/schemas/Envelope" } } },
      },
      "400": {
        description: "Validation error",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } },
      },
      ...(spec.auth === "none"
        ? {}
        : {
            "401": {
              description: "Missing or invalid credentials",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/ErrorEnvelope" } },
              },
            },
          }),
      ...(spec.auth === "admin"
        ? {
            "403": {
              description: "Insufficient role (admin or moderator required)",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/ErrorEnvelope" } },
              },
            },
          }
        : {}),
      "429": {
        description: "Rate limited",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } },
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Route registry — every `/api/v1/*` endpoint
// ---------------------------------------------------------------------------

interface PathSpec {
  path: string;
  methods: Partial<Record<"get" | "post" | "patch" | "delete" | "put", OperationSpec>>;
}

const LISTING_ID_PARAM = pathParameter("id", "Listing uuid, public id (`AD-4821`), or slug");

const ROUTES: PathSpec[] = [
  {
    path: "/health",
    methods: {
      get: {
        summary: "Service + database health probe (Postgres + pg_trgm)",
        tag: "System",
        auth: "none",
      },
    },
  },
  {
    path: "/listings",
    methods: {
      get: {
        summary: "Hybrid full-text + fuzzy search with filters and cursor pagination",
        tag: "Listings",
        auth: "none",
        query: { name: "SearchListingsQuery", schema: searchListingsQuerySchema },
      },
      post: {
        summary: "Create a listing (trust engine + plugin pipeline + webhooks)",
        tag: "Listings",
        auth: "required",
        body: { name: "CreateListingBody", schema: createListingBodySchema },
        successStatus: 201,
      },
    },
  },
  {
    path: "/listings/{id}",
    methods: {
      get: {
        summary: "Listing detail (opt-in view tracking via ?trackView=true)",
        tag: "Listings",
        auth: "public",
        extraParams: [
          {
            name: "trackView",
            in: "query",
            required: false,
            schema: { type: "string", enum: ["true", "false"] },
            description: "Set to true to increment viewsCount",
          },
        ],
      },
      patch: {
        summary: "Update an owned listing",
        tag: "Listings",
        auth: "required",
        body: { name: "UpdateListingBody", schema: updateListingBodySchema },
        extraParams: [LISTING_ID_PARAM],
      },
      delete: {
        summary: "Delete an owned listing",
        tag: "Listings",
        auth: "required",
        extraParams: [LISTING_ID_PARAM],
      },
    },
  },
  {
    path: "/listings/{id}/boost",
    methods: {
      post: {
        summary: "Upgrade an owned listing to a featured tier (ACID billing ledger)",
        tag: "Listings",
        auth: "required",
        body: { name: "BoostListingBody", schema: boostListingBodySchema },
        extraParams: [LISTING_ID_PARAM],
      },
    },
  },
  {
    path: "/listings/{id}/report",
    methods: {
      post: {
        summary: "Report a listing for moderation",
        tag: "Moderation",
        auth: "required",
        body: { name: "ReportListingBody", schema: reportListingBodySchema },
        extraParams: [LISTING_ID_PARAM],
      },
    },
  },
  {
    path: "/categories",
    methods: {
      get: { summary: "Active categories with attribute schemas", tag: "Catalog", auth: "none" },
    },
  },
  {
    path: "/locations",
    methods: {
      get: { summary: "Active locations", tag: "Catalog", auth: "none" },
    },
  },
  {
    path: "/currencies/rates",
    methods: {
      get: {
        summary: "Supported currencies with deterministic USD rates",
        tag: "Catalog",
        auth: "none",
      },
    },
  },
  {
    path: "/announcements/active",
    methods: {
      get: { summary: "The live storefront notice bar", tag: "Catalog", auth: "none" },
    },
  },
  {
    path: "/favorites",
    methods: {
      get: { summary: "The actor's saved listings", tag: "Favorites", auth: "required" },
      post: {
        summary: "Save a listing",
        tag: "Favorites",
        auth: "required",
        body: { name: "FavoriteBody", schema: favoriteBodySchema },
        successStatus: 201,
      },
    },
  },
  {
    path: "/favorites/{listingId}",
    methods: {
      delete: {
        summary: "Remove a saved listing",
        tag: "Favorites",
        auth: "required",
        extraParams: [pathParameter("listingId", "Listing uuid, public id, or slug")],
      },
    },
  },
  {
    path: "/conversations",
    methods: {
      get: { summary: "The actor's conversations", tag: "Messaging", auth: "required" },
      post: {
        summary: "Start a conversation with a listing's seller",
        tag: "Messaging",
        auth: "required",
        body: { name: "StartConversationBody", schema: startConversationBodySchema },
        successStatus: 201,
      },
    },
  },
  {
    path: "/conversations/{id}/messages",
    methods: {
      get: {
        summary: "List messages in a conversation (participation required)",
        tag: "Messaging",
        auth: "required",
        extraParams: [
          pathParameter("id", "Conversation uuid"),
          {
            name: "before",
            in: "query",
            required: false,
            schema: { type: "string" },
            description: "Keyset cursor for older messages",
          },
          {
            name: "limit",
            in: "query",
            required: false,
            schema: { type: "integer", minimum: 1, maximum: 100 },
          },
        ],
      },
      post: {
        summary: "Send a message in a conversation",
        tag: "Messaging",
        auth: "required",
        body: { name: "SendMessageBody", schema: sendMessageBodySchema },
        extraParams: [pathParameter("id", "Conversation uuid")],
      },
    },
  },
  {
    path: "/me",
    methods: {
      get: { summary: "The actor's profile + preferences", tag: "Me", auth: "required" },
      patch: {
        summary: "Update the actor's profile",
        tag: "Me",
        auth: "required",
        body: { name: "UpdateMeBody", schema: updateMeBodySchema },
      },
    },
  },
  {
    path: "/me/preferences",
    methods: {
      get: { summary: "The actor's storefront preferences", tag: "Me", auth: "required" },
      patch: {
        summary: "Update storefront preferences (currency, theme, radius, ...)",
        tag: "Me",
        auth: "required",
        body: { name: "UpdatePreferencesBody", schema: updatePreferencesBodySchema },
      },
    },
  },
  {
    path: "/uploads/token",
    methods: {
      post: {
        summary: "Issue a scoped client upload token (MIME allowlist + 4 MB cap)",
        tag: "Uploads",
        auth: "required",
        body: { name: "UploadTokenBody", schema: uploadTokenBodySchema },
      },
    },
  },
  {
    path: "/uploads",
    methods: {
      delete: {
        summary: "Delete an uploaded blob by canonical URL",
        tag: "Uploads",
        auth: "required",
        body: { name: "UploadDeleteBody", schema: uploadDeleteBodySchema },
      },
    },
  },
  {
    path: "/admin/overview",
    methods: {
      get: {
        summary: "Platform KPIs: GMV, status mix, reports, KYC, liquidity, revenue",
        tag: "Admin",
        auth: "admin",
      },
    },
  },
  {
    path: "/admin/listings",
    methods: {
      get: {
        summary: "Server-backed listings table (filters, sorting, pagination, ?format=csv)",
        tag: "Admin",
        auth: "admin",
        query: { name: "AdminListingsQuery", schema: adminListingsQuerySchema },
      },
    },
  },
  {
    path: "/admin/listings/similar",
    methods: {
      get: {
        summary: "Duplicate-detection and price-context report for one listing (pg_trgm)",
        tag: "Admin",
        auth: "admin",
        query: { name: "AdminSimilarQuery", schema: adminSimilarQuerySchema },
      },
    },
  },
  {
    path: "/admin/moderation",
    methods: {
      get: {
        summary: "Moderation queue (pending + flagged listings)",
        tag: "Admin",
        auth: "admin",
      },
    },
  },
  {
    path: "/admin/moderation/{id}/decide",
    methods: {
      post: {
        summary: "Apply one moderation decision (approve/reject/flag/pause/feature/delete)",
        tag: "Admin",
        auth: "admin",
        body: { name: "ModerationDecisionBody", schema: moderationDecisionBodySchema },
        extraParams: [pathParameter("id", "Listing uuid, public id, or slug")],
      },
    },
  },
  {
    path: "/admin/moderation/{id}/assign",
    methods: {
      post: {
        summary: "Assign the listing to an admin/moderator (null assigneeId unassigns)",
        tag: "Admin",
        auth: "admin",
        body: { name: "ModerationAssignBody", schema: moderationAssignBodySchema },
        extraParams: [pathParameter("id", "Listing uuid, public id, or slug")],
      },
    },
  },
  {
    path: "/admin/moderation/bulk",
    methods: {
      post: {
        summary: "Apply a batch of moderation decisions in one transaction",
        tag: "Admin",
        auth: "admin",
        body: { name: "ModerationBatchBody", schema: moderationBatchBodySchema },
      },
    },
  },
  {
    path: "/admin/users",
    methods: {
      get: {
        summary: "Search/filter users",
        tag: "Admin",
        auth: "admin",
        query: { name: "AdminUsersQuery", schema: adminUsersQuerySchema },
      },
    },
  },
  {
    path: "/admin/users/{id}",
    methods: {
      get: {
        summary: "User investigation payload (profile, listings, reports, sessions, API keys)",
        tag: "Admin",
        auth: "admin",
        extraParams: [pathParameter("id", "User uuid")],
      },
      patch: {
        summary: "Update a user (role, trust score, profile fields)",
        tag: "Admin",
        auth: "admin",
        body: { name: "AdminUpdateUserBody", schema: adminUpdateUserBodySchema },
        extraParams: [pathParameter("id", "User uuid")],
      },
    },
  },
  {
    path: "/admin/users/{id}/kyc",
    methods: {
      post: {
        summary: "Verify or revoke a user's KYC badge",
        tag: "Admin",
        auth: "admin",
        body: { name: "KycStatusBody", schema: kycStatusBodySchema },
        extraParams: [pathParameter("id", "User uuid")],
      },
    },
  },
  {
    path: "/admin/users/{id}/ban",
    methods: {
      post: {
        summary: "Ban a user (empty body lifts the ban)",
        tag: "Admin",
        auth: "admin",
        body: { name: "BanUserBody", schema: banUserBodySchema },
        extraParams: [pathParameter("id", "User uuid")],
      },
    },
  },
  {
    path: "/admin/users/{id}/sessions/{sessionId}",
    methods: {
      delete: {
        summary: "Revoke one Better Auth session of a user",
        tag: "Admin",
        auth: "admin",
        extraParams: [pathParameter("id", "User uuid"), pathParameter("sessionId", "Session uuid")],
      },
    },
  },
  {
    path: "/admin/users/{id}/revoke-sessions",
    methods: {
      post: {
        summary: "Revoke every Better Auth session of a user",
        tag: "Admin",
        auth: "admin",
        extraParams: [pathParameter("id", "User uuid")],
      },
    },
  },
  {
    path: "/admin/categories",
    methods: {
      get: { summary: "Categories with listing counts", tag: "Admin", auth: "admin" },
      post: {
        summary: "Create a category",
        tag: "Admin",
        auth: "admin",
        body: { name: "AdminCreateCategoryBody", schema: adminCreateCategoryBodySchema },
        successStatus: 201,
      },
    },
  },
  {
    path: "/admin/categories/{id}",
    methods: {
      patch: {
        summary: "Update a category (fees, schema, visibility)",
        tag: "Admin",
        auth: "admin",
        body: { name: "AdminUpdateCategoryBody", schema: adminUpdateCategoryBodySchema },
        extraParams: [pathParameter("id", "Category uuid")],
      },
    },
  },
  {
    path: "/admin/categories/{id}/impact",
    methods: {
      get: {
        summary: "Attribute-impact report: listings storing ?key= under attributes",
        tag: "Admin",
        auth: "admin",
        query: { name: "CategoryImpactQuery", schema: categoryImpactQuerySchema },
        extraParams: [pathParameter("id", "Category uuid")],
      },
    },
  },
  {
    path: "/admin/reports",
    methods: {
      get: {
        summary: "Abuse reports queue",
        tag: "Admin",
        auth: "admin",
        query: { name: "AdminReportsQuery", schema: adminReportsQuerySchema },
      },
    },
  },
  {
    path: "/admin/reports/{id}",
    methods: {
      patch: {
        summary: "Resolve or dismiss a report",
        tag: "Admin",
        auth: "admin",
        body: { name: "ResolveReportBody", schema: resolveReportBodySchema },
        extraParams: [pathParameter("id", "Report uuid or public id (RPT-902)")],
      },
    },
  },
  {
    path: "/admin/transactions",
    methods: {
      get: {
        summary: "Billing ledger",
        tag: "Admin",
        auth: "admin",
        query: { name: "AdminTransactionsQuery", schema: adminTransactionsQuerySchema },
      },
    },
  },
  {
    path: "/admin/audit-logs",
    methods: {
      get: {
        summary: "Append-only audit trail",
        tag: "Admin",
        auth: "admin",
        query: { name: "AdminAuditLogsQuery", schema: adminAuditLogsQuerySchema },
      },
    },
  },
  {
    path: "/admin/webhooks",
    methods: {
      get: { summary: "List webhooks (secrets stripped)", tag: "Admin", auth: "admin" },
      post: {
        summary: "Register a webhook (HMAC-SHA256 signed deliveries)",
        tag: "Admin",
        auth: "admin",
        body: { name: "WebhookBody", schema: webhookBodySchema },
        successStatus: 201,
      },
    },
  },
  {
    path: "/admin/webhooks/{id}",
    methods: {
      patch: {
        summary: "Update a webhook",
        tag: "Admin",
        auth: "admin",
        body: { name: "WebhookUpdateBody", schema: webhookUpdateBodySchema },
        extraParams: [pathParameter("id", "Webhook uuid")],
      },
      delete: {
        summary: "Delete a webhook",
        tag: "Admin",
        auth: "admin",
        extraParams: [pathParameter("id", "Webhook uuid")],
      },
    },
  },
  {
    path: "/admin/webhooks/{id}/ping",
    methods: {
      post: {
        summary: "Deliver a signed ping to a webhook",
        tag: "Admin",
        auth: "admin",
        extraParams: [pathParameter("id", "Webhook uuid")],
      },
    },
  },
  {
    path: "/admin/settings",
    methods: {
      get: { summary: "Platform governance settings singleton", tag: "Admin", auth: "admin" },
      patch: {
        summary: "Update platform settings",
        tag: "Admin",
        auth: "admin",
        body: { name: "SettingsUpdateBody", schema: settingsUpdateBodySchema },
      },
    },
  },
  {
    path: "/admin/announcements",
    methods: {
      post: {
        summary: "Publish the storefront notice bar",
        tag: "Admin",
        auth: "admin",
        body: { name: "AnnouncementBody", schema: announcementBodySchema },
      },
    },
  },
  {
    path: "/plugins/{pluginId}/{path}",
    methods: {
      get: {
        summary: "Invoke a registered plugin endpoint over GET (role-enforced)",
        tag: "Plugins",
        auth: "required",
        extraParams: [
          pathParameter("pluginId", "Plugin id, e.g. opentrove-announcements"),
          pathParameter("path", "Plugin endpoint path, e.g. current"),
        ],
      },
      post: {
        summary: "Invoke a registered plugin endpoint over POST (role-enforced)",
        tag: "Plugins",
        auth: "required",
        extraParams: [
          pathParameter("pluginId", "Plugin id"),
          pathParameter("path", "Plugin endpoint path"),
        ],
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Document assembly
// ---------------------------------------------------------------------------

function baseComponents(): Record<string, JsonSchema> {
  return {
    Envelope: {
      type: "object",
      properties: {
        data: { description: "Payload; shape depends on the endpoint" },
        meta: {
          type: "object",
          description: "Pagination / totals metadata",
          properties: {
            total: { type: "integer" },
            nextCursor: { type: ["string", "null"] },
            page: { type: "integer" },
            pageSize: { type: "integer" },
          },
        },
      },
      required: ["data"],
    },
    ErrorEnvelope: {
      type: "object",
      properties: {
        error: {
          type: "object",
          properties: {
            code: {
              type: "string",
              enum: [
                "UNAUTHORIZED",
                "FORBIDDEN",
                "NOT_FOUND",
                "VALIDATION_ERROR",
                "RATE_LIMITED",
                "PLUGIN_REJECTED",
                "BAD_REQUEST",
                "UNPROCESSABLE",
                "CONFLICT",
                "STORAGE_NOT_CONFIGURED",
              ],
            },
            message: { type: "string" },
            details: {},
          },
          required: ["code", "message"],
        },
      },
      required: ["error"],
    },
    ListingCondition: {
      type: "string",
      enum: [...LISTING_CONDITIONS],
    },
  };
}

/** Builds the complete OpenAPI 3.1 document (cached per process). */
export function buildOpenApiDocument(): Record<string, unknown> {
  const components = baseComponents();
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of ROUTES) {
    const pathItem: Record<string, unknown> = {};
    for (const [method, spec] of Object.entries(route.methods)) {
      pathItem[method] = operation(spec, components);
    }
    paths[`/api/v1${route.path}`] = pathItem;
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "OpenTrove REST API",
      version: "1.0.0",
      summary: "Marketplace, moderation, and governance API for OpenTrove",
      description:
        "P2P classifieds for Ethiopia: hybrid search (tsvector + pg_trgm), trust-engine moderation, featured boosts, HMAC webhooks, and an admin control plane. Authenticate with a session cookie, `Authorization: Bearer` (session token or `ot_` API key), or the `x-api-key` header. AI agents drive the same platform over MCP: the remote Streamable HTTP JSON-RPC transport at `/api/mcp` (role-scoped user/admin tools plus `opentrove://` resources) or the local stdio CLI (`pnpm --filter @opentrove/mcp mcp:stdio`), authenticated with the same `ot_` API keys — see the MCP Server guide in the documentation portal.",
      license: { name: "MIT" },
    },
    servers: [{ url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000" }],
    tags: [
      { name: "System", description: "Health and diagnostics" },
      { name: "Listings", description: "Storefront search, posting, editing, boosts" },
      { name: "Catalog", description: "Categories, locations, currencies, announcements" },
      { name: "Favorites", description: "Saved listings" },
      { name: "Messaging", description: "Buyer/seller conversations" },
      { name: "Me", description: "Profile and preferences" },
      { name: "Uploads", description: "Client upload tokens and blob deletion" },
      { name: "Moderation", description: "Community reports" },
      { name: "Admin", description: "Admin/moderator control plane" },
      { name: "Plugins", description: "Dynamic plugin endpoint dispatch" },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "better-auth.session_token",
          description: "Better Auth browser session cookie",
        },
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Session bearer token or `ot_`-prefixed API key",
        },
        apiKeyAuth: {
          type: "apiKey",
          in: "header",
          name: "x-api-key",
          description: "Scoped API key (`ot_`-prefixed)",
        },
      },
      schemas: components,
    },
    paths,
  };
}

type OpenApiGlobal = typeof globalThis & { __opentroveOpenApi?: Record<string, unknown> };
const globalForOpenApi = globalThis as OpenApiGlobal;

/** Cached document accessor (compilation happens once per process). */
export function getOpenApiDocument(): Record<string, unknown> {
  if (!globalForOpenApi.__opentroveOpenApi) {
    globalForOpenApi.__opentroveOpenApi = buildOpenApiDocument();
  }
  return globalForOpenApi.__opentroveOpenApi;
}
