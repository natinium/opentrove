/**
 * Zod v4 request schemas for `/api/v1/*`. These are the single source of
 * truth: routes validate with them, the OpenAPI 3.1 document is generated
 * from them via `z.toJSONSchema()`, and `@opentrove/client` mirrors them
 * as TypeScript types.
 */
import { WEBHOOK_EVENTS } from "@opentrove/core";
import { z } from "zod";

export const LISTING_CONDITIONS = [
  "brand_new",
  "like_new",
  "good",
  "fair",
  "for_parts",
  "not_applicable",
] as const;

export const LISTING_STATUSES = [
  "draft",
  "pending",
  "approved",
  "flagged",
  "paused",
  "sold",
  "rejected",
  "expired",
] as const;

export const FEATURED_TIERS = ["standard", "featured", "spotlight"] as const;

export const SUPPORTED_CURRENCIES = ["USD", "ETB", "EUR", "GBP"] as const;

export const SEARCH_SORTS = [
  "relevance",
  "featured",
  "newest",
  "price_asc",
  "price_desc",
  "popular",
] as const;

export const ATTRIBUTES_FILTER_SCHEMA = z.record(
  z.string(),
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.object({ eq: z.union([z.string(), z.number(), z.boolean()]) }).strict(),
    z.object({ gte: z.number() }).strict(),
    z.object({ lte: z.number() }).strict(),
    z
      .object({
        eq: z.union([z.string(), z.number(), z.boolean()]).optional(),
        gte: z.number().optional(),
        lte: z.number().optional(),
      })
      .strict(),
  ]),
);

/** Query parameters for `GET /api/v1/listings` (search + filters). */
export const searchListingsQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  location: z.string().trim().min(1).max(60).optional(),
  condition: z.enum(LISTING_CONDITIONS).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  verifiedOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  /** Restrict results to one seller's listings (public seller pages). */
  sellerId: z.uuid().optional(),
  /** Authenticated: the actor's own listings in ANY status (My Listings). */
  mine: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  attributes: z.string().optional(), // JSON-encoded AttributeFilter map
  sort: z.enum(SEARCH_SORTS).default("relevance"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(512).optional(),
});

export const searchListingsResponseSchema = z.object({
  items: z.array(z.object({ id: z.string(), publicId: z.string() }).passthrough()),
  nextCursor: z.string().nullable(),
  total: z.number().int(),
});

/** Body for `POST /api/v1/listings`. */
export const createListingBodySchema = z.object({
  title: z.string().trim().min(6).max(160),
  description: z.string().trim().min(20).max(5000),
  priceCents: z.number().int().min(0).max(100_000_000_00).nullable(),
  categoryId: z.string().min(1),
  locationId: z.string().min(1).nullable().optional(),
  condition: z.enum(LISTING_CONDITIONS),
  currency: z.enum(SUPPORTED_CURRENCIES).default("USD"),
  priceSuffix: z.string().max(10).default(""),
  isNegotiable: z.boolean().default(true),
  attributes: z.record(z.string(), z.unknown()).default({}),
  images: z
    .array(
      z.object({
        url: z.url().max(2000),
        storageKey: z.string().max(2000).optional(),
        altText: z.string().max(160).optional(),
        position: z.number().int().min(0).max(99).optional(),
      }),
    )
    .max(6)
    .default([]),
});

/** Body for `PATCH /api/v1/listings/[id]` (owner or staff). */
export const updateListingBodySchema = z
  .object({
    title: z.string().trim().min(6).max(160).optional(),
    description: z.string().trim().min(20).max(5000).optional(),
    priceCents: z.number().int().min(0).max(100_000_000_00).nullable().optional(),
    locationId: z.string().min(1).nullable().optional(),
    isNegotiable: z.boolean().optional(),
    attributes: z.record(z.string(), z.unknown()).optional(),
    status: z.enum(["paused", "sold", "draft"]).optional(),
    priceSuffix: z.string().max(10).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field" });

/** Body for `POST /api/v1/listings/[id]/boost` (duration comes from the boost package). */
export const boostListingBodySchema = z.object({
  tier: z.enum(["featured", "spotlight"]),
});

/** Body for `POST /api/v1/listings/[id]/report`. */
export const reportListingBodySchema = z.object({
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().max(2000).optional(),
  severity: z.enum(["low", "medium", "high"]).default("medium"),
});

/** `GET /api/v1/me` + `PATCH /api/v1/me`. */
export const updateMeBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    image: z.url().max(2000).nullable().optional(),
    phone: z.string().trim().max(32).optional(),
    locationCity: z.string().trim().max(80).optional(),
    bio: z.string().trim().max(500).optional(),
    handle: z.string().trim().min(3).max(40).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field" });

/** Body for `PATCH /api/v1/me/preferences`. */
export const updatePreferencesBodySchema = z
  .object({
    preferredCurrency: z.enum(SUPPORTED_CURRENCIES).optional(),
    defaultLocation: z.string().trim().max(100).nullable().optional(),
    searchRadiusKm: z.number().int().min(1).max(500).optional(),
    compactCards: z.boolean().optional(),
    theme: z.enum(["system", "light", "dark"]).optional(),
    maskPhone: z.boolean().optional(),
    escrowDefault: z.boolean().optional(),
    priceAlerts: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field" });

/** `POST /api/v1/favorites` / `DELETE /api/v1/favorites`. */
export const favoriteBodySchema = z.object({ listingId: z.string().min(1) });

/** Body for `POST /api/v1/conversations`. */
export const startConversationBodySchema = z.object({
  listingId: z.string().min(1),
  body: z.string().trim().min(1).max(2000),
});

/** Body for `POST /api/v1/conversations/[id]/messages`. */
export const sendMessageBodySchema = z.object({ body: z.string().trim().min(1).max(2000) });

/** Body for the client upload token request result (`POST /api/v1/uploads/token`). */
export const uploadConstraintsSchema = z.object({
  allowedContentTypes: z.array(z.string()),
  maximumSizeInBytes: z.number().int().positive(),
});

/** Upload MIME allowlist (storefront listing images). */
export const UPLOAD_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Hard per-file size cap for listing images. */
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

/** Body for `POST /api/v1/uploads/token`. */
export const uploadTokenBodySchema = z.object({
  contentType: z.enum(UPLOAD_CONTENT_TYPES),
  /** Declared payload size; validated against the cap before a token is issued. */
  sizeBytes: z.number().int().min(1).max(UPLOAD_MAX_BYTES).optional(),
  /** When present, the listing whose gallery the upload joins (ownership + image-count check). */
  listingId: z.string().min(1).optional(),
});

/** Body for `DELETE /api/v1/uploads`. */
export const uploadDeleteBodySchema = z.object({
  url: z.url().max(2000),
});

/** Admin: single moderation decision (`POST /api/v1/admin/moderation/[id]/decide`). */
export const moderationDecisionBodySchema = z.object({
  action: z.enum(["approve", "reject", "flag", "pause", "feature", "unfeature", "delete"]),
  note: z.string().trim().max(500).optional(),
  /** Featured tier for `action: "feature"` (defaults to `featured`). */
  tier: z.enum(["featured", "spotlight"]).optional(),
});

/** Admin: batch moderation decisions. */
export const moderationBatchBodySchema = z.object({
  decisions: z
    .array(moderationDecisionBodySchema.extend({ listingId: z.string().min(1) }))
    .min(1)
    .max(50),
});

/** Admin: assign/unassign a listing (`POST /api/v1/admin/moderation/[id]/assign`). */
export const moderationAssignBodySchema = z.object({
  /** Target admin/moderator user id; `null` unassigns. */
  assigneeId: z.string().min(1).nullable(),
});

/** Admin: ban a user (`POST /api/v1/admin/users/[id]/ban`). */
export const banUserBodySchema = z.object({
  banReason: z.string().trim().min(3).max(300),
  banExpiresInDays: z.number().int().min(1).max(365).optional(),
});

/** Admin: set KYC status (`POST /api/v1/admin/users/[id]/kyc`). */
export const kycStatusBodySchema = z.object({
  status: z.enum(["unverified", "pending", "verified"]),
});

/** Admin: create/update webhooks. */
export const webhookBodySchema = z.object({
  url: z.url().max(2000),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
  isActive: z.boolean().default(true),
});

export const webhookUpdateBodySchema = webhookBodySchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field" });

/** Admin: platform settings patch. */
export const settingsUpdateBodySchema = z
  .object({
    siteName: z.string().trim().min(1).max(80).optional(),
    autoApproveVerified: z.boolean().optional(),
    priceAnomalyGuard: z.boolean().optional(),
    escrowBeta: z.boolean().optional(),
    requirePhoneVerify: z.boolean().optional(),
    moderationMode: z.enum(["auto_approve", "risk_gated", "manual_review"]).optional(),
    maxImagesPerListing: z.number().int().min(1).max(12).optional(),
    listingExpiryDays: z.number().int().min(1).max(365).optional(),
    defaultCurrency: z.enum(SUPPORTED_CURRENCIES).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field" });

/** Admin: publish an announcement. */
export const announcementBodySchema = z.object({
  text: z.string().trim().min(4).max(300),
  variant: z.enum(["nebula", "royal", "aurora"]).default("nebula"),
  isActive: z.boolean().default(true),
});

/** Admin: resolve a report. */
export const resolveReportBodySchema = z.object({
  status: z.enum(["resolved", "dismissed"]),
  resolutionNote: z.string().trim().max(500).optional(),
});

/** Admin: list query (shared pagination). */
export const adminListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().trim().max(30).optional(),
  q: z.string().trim().max(120).optional(),
});

/** Admin: query for `GET /api/v1/admin/listings` (search, filters, sort, CSV). */
export const adminListingsQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  status: z.enum(LISTING_STATUSES).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  location: z.string().trim().min(1).max(80).optional(),
  minRisk: z.coerce.number().int().min(0).max(100).optional(),
  maxRisk: z.coerce.number().int().min(0).max(100).optional(),
  /** Assignment facet for the moderation queue (9C-5; `me` = the actor). */
  assignee: z.enum(["all", "me", "unassigned"]).default("all"),
  sortBy: z.enum(["createdAt", "riskScore", "priceCents", "viewsCount"]).default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  format: z.enum(["json", "csv"]).default("json"),
});

/** Admin: query for `GET /api/v1/admin/listings/similar`. */
export const adminSimilarQuerySchema = z.object({
  /** Listing uuid, `AD-####` public id, or slug. */
  id: z.string().trim().min(1).max(120),
  /** pg_trgm similarity floor (0.1–1); defaults to the 0.55 dup bar. */
  threshold: z.coerce.number().min(0.1).max(1).default(0.55),
});

/** Admin: query for `GET /api/v1/admin/users`. */
export const adminUsersQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  role: z.enum(["user", "moderator", "admin"]).optional(),
  kycStatus: z.enum(["unverified", "pending", "verified"]).optional(),
  banned: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Admin: patch a user's governance fields (`PATCH /api/v1/admin/users/[id]`). */
export const adminUpdateUserBodySchema = z
  .object({
    role: z.enum(["user", "moderator", "admin"]).optional(),
    trustScore: z.number().int().min(0).max(100).optional(),
    locationCity: z.string().trim().max(80).nullable().optional(),
    bio: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field" });

/** Admin: dynamic category attribute definition (mirrors `CategoryAttributeDef`). */
export const categoryAttributeDefSchema = z.object({
  key: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(120),
  type: z.enum(["text", "number", "select", "boolean"]),
  required: z.boolean().optional(),
  filterable: z.boolean().optional(),
  options: z.array(z.string().trim().min(1).max(80)).max(60).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  helpText: z.string().trim().max(200).optional(),
});

/** Admin: create a category (`POST /api/v1/admin/categories`). */
export const adminCreateCategoryBodySchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case"),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().min(1).max(60).optional(),
  postFeeCents: z.number().int().min(0).optional(),
  featuredFeeCents: z.number().int().min(0).optional(),
  attributeSchema: z.array(categoryAttributeDefSchema).default([]),
});

/** Admin: update a category (`PATCH /api/v1/admin/categories/[id]`). */
export const adminUpdateCategoryBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    icon: z.string().trim().min(1).max(60).optional(),
    postFeeCents: z.number().int().min(0).optional(),
    featuredFeeCents: z.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
    attributeSchema: z.array(categoryAttributeDefSchema).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Provide at least one field" });

/** Admin: query for `GET /api/v1/admin/reports`. */
export const adminReportsQuerySchema = z.object({
  status: z.enum(["open", "resolved", "dismissed"]).optional(),
  severity: z.enum(["low", "medium", "high"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Admin: query for `GET /api/v1/admin/transactions`. */
export const adminTransactionsQuerySchema = z.object({
  tier: z.string().trim().min(1).max(60).optional(),
  status: z.enum(["pending", "paid", "refunded", "failed"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Admin: query for `GET /api/v1/admin/audit-logs`. */
export const adminAuditLogsQuerySchema = z.object({
  stream: z.enum(["moderation", "billing", "trust", "system", "mcp"]).optional(),
  q: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Admin: query for `GET /api/v1/admin/webhooks/{id}/deliveries`. */
export const adminWebhookDeliveriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

/** Admin: body for `POST /api/v1/admin/moderation/{id}/assign`. */
export const assignModerationBodySchema = z.object({
  assigneeId: z.string().min(1).nullable(),
});

/** Admin: query for `GET /api/v1/admin/listings/similar`. */
export const similarListingsQuerySchema = z.object({
  id: z.string().trim().min(4).max(40),
});

/** Admin: query for `GET /api/v1/admin/categories/{id}/impact`. */
export const categoryImpactQuerySchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9_]+$/, "Use the snake_case attribute key"),
});

export type SearchListingsQuery = z.infer<typeof searchListingsQuerySchema>;
export type CreateListingBody = z.infer<typeof createListingBodySchema>;
export type UpdateListingBody = z.infer<typeof updateListingBodySchema>;
export type BoostListingBody = z.infer<typeof boostListingBodySchema>;
export type ReportListingBody = z.infer<typeof reportListingBodySchema>;
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;
export type UpdatePreferencesBody = z.infer<typeof updatePreferencesBodySchema>;
export type FavoriteBody = z.infer<typeof favoriteBodySchema>;
export type StartConversationBody = z.infer<typeof startConversationBodySchema>;
export type SendMessageBody = z.infer<typeof sendMessageBodySchema>;
export type ModerationDecisionBody = z.infer<typeof moderationDecisionBodySchema>;
export type ModerationBatchBody = z.infer<typeof moderationBatchBodySchema>;
export type BanUserBody = z.infer<typeof banUserBodySchema>;
export type KycStatusBody = z.infer<typeof kycStatusBodySchema>;
export type WebhookBody = z.infer<typeof webhookBodySchema>;
export type WebhookUpdateBody = z.infer<typeof webhookUpdateBodySchema>;
export type SettingsUpdateBody = z.infer<typeof settingsUpdateBodySchema>;
export type AnnouncementBody = z.infer<typeof announcementBodySchema>;
export type ResolveReportBody = z.infer<typeof resolveReportBodySchema>;
export type AdminListQuery = z.infer<typeof adminListQuerySchema>;
export type AdminListingsQuery = z.infer<typeof adminListingsQuerySchema>;
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
export type AdminUpdateUserBody = z.infer<typeof adminUpdateUserBodySchema>;
export type AdminCategoryAttributeDef = z.infer<typeof categoryAttributeDefSchema>;
export type AdminCreateCategoryBody = z.infer<typeof adminCreateCategoryBodySchema>;
export type AdminUpdateCategoryBody = z.infer<typeof adminUpdateCategoryBodySchema>;
export type AdminReportsQuery = z.infer<typeof adminReportsQuerySchema>;
export type AdminTransactionsQuery = z.infer<typeof adminTransactionsQuerySchema>;
export type AdminAuditLogsQuery = z.infer<typeof adminAuditLogsQuerySchema>;
