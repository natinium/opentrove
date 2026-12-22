/**
 * Wire types for `@opentrove/client`.
 *
 * Every interface here mirrors the canonical API contract 1:1 — field names
 * match `apps/web/src/lib/api/schemas.ts` (the Zod v4 source of truth)
 * exactly, and response shapes mirror the serialized Drizzle rows returned
 * by the route handlers. Dates travel as ISO-8601 strings, so database
 * `Date` columns are typed as `string` throughout.
 *
 * Shared domain vocabulary (`SearchSort`, `AttributeFilter`,
 * `CreateListingImageInput`, `SearchItem`) is re-exported type-only from
 * `@opentrove/core` so server and SDK never drift apart.
 */

import type {
  AttributeFilter as CoreAttributeFilter,
  CategoryView as CoreCategoryView,
  CreateListingImageInput as CoreCreateListingImageInput,
  SearchItem as CoreSearchItem,
  SearchSort as CoreSearchSort,
} from "@opentrove/core";

/** Sort orders accepted by `GET /api/v1/listings` (see core's search service). */
export type SearchSort = CoreSearchSort;

/** JSONB attribute filter map (`{ eq?, gte?, lte? }` per attribute key). */
export type AttributeFilter = CoreAttributeFilter;

/** Gallery image payload accepted on listing create. */
export type CreateListingImageInput = CoreCreateListingImageInput;

/**
 * A search-result listing as it travels over JSON. Identical to core's
 * `SearchItem` except `createdAt` is an ISO-8601 string, not a `Date`.
 */
export type ListingSearchItem = Omit<CoreSearchItem, "createdAt"> & { createdAt: string };

// ---------------------------------------------------------------------------
// Shared vocabulary
// ---------------------------------------------------------------------------

/** Listing condition vocabulary (`LISTING_CONDITIONS` in the API schemas). */
export type ListingCondition =
  "brand_new" | "like_new" | "good" | "fair" | "for_parts" | "not_applicable";

/** Moderation pipeline states (`LISTING_STATUSES`). */
export type ListingStatus =
  "draft" | "pending" | "approved" | "flagged" | "paused" | "sold" | "rejected" | "expired";

/** Featured boost tiers (`FEATURED_TIERS`). */
export type FeaturedTier = "standard" | "featured" | "spotlight";

/** Paid boost tiers purchasable through `listings.boost`. */
export type BoostTier = "featured" | "spotlight";

/** Currencies with deterministic USD conversion rates. */
export type SupportedCurrency = "USD" | "ETB" | "EUR" | "GBP";

/** Seller verification states. */
export type KycStatus = "unverified" | "pending" | "verified";

/** Community report severity triage. */
export type ReportSeverity = "low" | "medium" | "high";

/** Community report lifecycle. */
export type ReportStatus = "open" | "resolved" | "dismissed";

/** HTTP methods accepted by the plugin passthrough. */
export type PluginHttpMethod = "GET" | "POST" | "PATCH" | "DELETE" | "PUT";

/** All HTTP methods the SDK transport can issue. */
export type HttpMethod = PluginHttpMethod | "HEAD";

/**
 * Minimal fetch signature. Assign `globalThis.fetch`, an `undici` instance,
 * a React Native polyfill, or a test double — the SDK never assumes a
 * specific runtime.
 */
export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * Request credentials mode, mirroring the DOM `RequestCredentials` union
 * (declared locally so the SDK works with or without the DOM lib).
 */
export type RequestCredentials = "include" | "same-origin" | "omit";

/**
 * Pagination meta carried by the response envelope. Mirrors the server's
 * `ApiMeta` (`apps/web/src/lib/api/response.ts`); unknown keys are passed
 * through untouched.
 */
export interface ApiMeta {
  /** Total matching rows across all pages (when the endpoint computes it). */
  total?: number;
  /** Opaque keyset cursor for the next page (`null` on the last page). */
  nextCursor?: string | null;
  /** 1-based page number (page-based admin listings). */
  page?: number;
  /** Page size used by the server for the current response. */
  pageSize?: number;
  [key: string]: unknown;
}

/**
 * A full result page: the envelope's `data` array plus its `meta`.
 * Returned by `listings.searchPage` and other paginated helpers.
 */
export interface Page<T> {
  items: T[];
  meta?: ApiMeta;
}

/** Structured body of the server's error envelope. */
export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

// ---------------------------------------------------------------------------
// Listings
// ---------------------------------------------------------------------------

/**
 * Query parameters for `GET /api/v1/listings`
 * (`searchListingsQuerySchema` in the API schemas).
 */
export interface SearchListingsParams {
  /** Free-text query (hybrid full-text + `pg_trgm` fuzzy search). */
  q?: string;
  /** Category slug. */
  category?: string;
  /** Location slug. */
  location?: string;
  condition?: ListingCondition;
  /** Minimum price (in cents). */
  minPrice?: number;
  /** Maximum price (in cents). */
  maxPrice?: number;
  /** Only listings from KYC-verified sellers. */
  verifiedOnly?: boolean;
  /** Restrict results to one seller's listings (public seller pages). */
  sellerId?: string;
  /** Authenticated: the actor's own listings in ANY status (My Listings). */
  mine?: boolean;
  /**
   * Dynamic attribute filters: either a pre-encoded JSON string or a filter
   * map (auto-encoded with `JSON.stringify` by the SDK).
   */
  attributes?: string | Record<string, AttributeFilter>;
  sort?: SearchSort;
  /** Page size (1-50, server default 20). */
  limit?: number;
  /** Opaque cursor from a previous page's `meta.nextCursor`. */
  cursor?: string;
}

/** Options for `listings.get`. */
export interface GetListingOptions {
  /**
   * Bump `views_count` for this fetch. Opt-in so crawlers and prefetches
   * never inflate view numbers.
   */
  trackView?: boolean;
}

/**
 * Body for `POST /api/v1/listings` (`createListingBodySchema`).
 * Server-side validation is authoritative; the SDK stays a thin client.
 */
export interface CreateListingInput {
  title: string;
  description: string;
  /** `null` renders as "Contact for Price". */
  priceCents: number | null;
  categoryId: string;
  locationId?: string | null;
  condition: ListingCondition;
  currency?: SupportedCurrency;
  priceSuffix?: string;
  isNegotiable?: boolean;
  attributes?: Record<string, unknown>;
  images?: CreateListingImageInput[];
}

/** Body for `PATCH /api/v1/listings/{id}` (`updateListingBodySchema`). */
export interface UpdateListingInput {
  title?: string;
  description?: string;
  priceCents?: number | null;
  locationId?: string | null;
  isNegotiable?: boolean;
  attributes?: Record<string, unknown>;
  status?: "paused" | "sold" | "draft";
  priceSuffix?: string;
}

/** Body for `POST /api/v1/listings/{id}/report` (`reportListingBodySchema`). */
export interface ReportListingInput {
  reason: string;
  details?: string;
  severity?: ReportSeverity;
}

/** A serialized `listings` row (all timestamps are ISO-8601 strings). */
export interface ListingRecord {
  id: string;
  /** Human-facing reference, e.g. `AD-4821`. */
  publicId: string;
  slug: string;
  userId: string;
  categoryId: string;
  locationId: string | null;
  title: string;
  description: string;
  /** `null` renders as "Contact for Price". */
  priceCents: number | null;
  currency: string;
  priceSuffix: string;
  isNegotiable: boolean;
  condition: ListingCondition;
  status: ListingStatus;
  featured: boolean;
  featuredTier: FeaturedTier;
  featuredUntil: string | null;
  /** Trust engine output (0 = guaranteed scam, 100 = pristine). */
  riskScore: number;
  riskReasons: string[];
  similarityFlag: boolean;
  attributes: Record<string, unknown>;
  viewsCount: number;
  savesCount: number;
  rejectionReason: string | null;
  expiresAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Gallery image as serialized by the listing detail endpoint. */
export interface ListingImageView {
  url: string;
  altText: string | null;
  position: number;
}

/** Public seller summary embedded in the listing detail view. */
export interface ListingSellerView {
  id: string;
  handle: string;
  name: string;
  avatarBg: string;
  kycStatus: string;
  trustScore: number;
  /** Numeric rating serialized as a string (Postgres `numeric` column). */
  rating: string;
  reviewsCount: number;
  locationCity: string | null;
  /** ISO-8601 account creation date ("member since"). */
  memberSince: string;
  /**
   * Contact phone, present only when the seller's `maskPhone` preference is
   * disabled. `null` means "ask in chat".
   */
  contactPhone: string | null;
}

/** Full listing detail view (record + gallery + seller + catalog summaries). */
export interface ListingDetail extends ListingRecord {
  images: ListingImageView[];
  seller: ListingSellerView;
  category: { slug: string; name: string; icon: string };
  location: { slug: string; name: string } | null;
  _links: { self: string };
}

/** Result of `POST /api/v1/listings` — created row plus plugin pipeline info. */
export interface CreateListingResult {
  listing: ListingRecord;
  /** Mutations applied by plugins, in registration order. */
  pluginPatches: Array<Record<string, unknown>>;
  /** Pipeline stages that ran (e.g. `beforeListingCreate`, `afterListingCreate`). */
  hooksRun: string[];
}

/** Result of `PATCH /api/v1/listings/{id}`. */
export interface UpdateListingResult {
  listing: ListingRecord;
}

/** Result of `DELETE /api/v1/listings/{id}`. */
export interface DeleteListingResult {
  deleted: boolean;
  publicId: string;
}

/**
 * Result of `POST /api/v1/listings/{id}/boost` (the `featuredBoostsPlugin`
 * endpoint response: ledger row committed, listing upgraded).
 */
export interface BoostListingResult {
  listingId: string;
  publicId: string;
  tier: FeaturedTier;
  featuredUntil: string | null;
  feeCents: number;
}

/** A serialized `reports` row. */
export interface ReportRecord {
  id: string;
  /** Human-facing reference, e.g. `RPT-902`. */
  publicId: string;
  listingId: string;
  reporterId: string;
  reason: string;
  details: string | null;
  severity: ReportSeverity;
  status: ReportStatus;
  resolvedBy: string | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

/** Result of `POST /api/v1/listings/{id}/report`. */
export interface ReportListingResult {
  report: ReportRecord;
}

// ---------------------------------------------------------------------------
// Catalog, currencies, announcements
// ---------------------------------------------------------------------------

/** An active category as returned by `GET /api/v1/categories` (core `CategoryView`). */
export type CategoryItem = CoreCategoryView;

/** An active marketplace location (`GET /api/v1/locations`). */
export interface LocationItem {
  id: string;
  slug: string;
  name: string;
  region: string | null;
  countryCode: string | null;
  isActive: boolean;
}

/** Supported currencies with deterministic USD conversion rates. */
export interface CurrencyRates {
  base: string;
  /** Currency code -> units per base unit (e.g. `{ USD: 1, ETB: 57.5 }`). */
  rates: Record<string, number>;
  supported: string[];
}

/** A storefront announcement row. */
export interface AnnouncementRecord {
  id: string;
  text: string;
  isActive: boolean;
  /** Brand variant: `nebula` | `royal` | `aurora`. */
  variant: string;
  updatedBy: string | null;
  updatedAt: string;
}

/** Payload of `GET /api/v1/announcements/active` (null when nothing is live). */
export interface ActiveAnnouncement {
  announcement: AnnouncementRecord | null;
}

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------

/** A saved listing row (`GET /api/v1/favorites`) — full search-feed shape. */
export interface FavoriteItem {
  savedAt: string;
  listing: ListingSearchItem;
}

/** Result of `POST /api/v1/favorites`. */
export interface AddFavoriteResult {
  saved: boolean;
  listingId: string;
  publicId: string;
}

/** Result of `DELETE /api/v1/favorites/{listingId}`. */
export interface RemoveFavoriteResult {
  removed: boolean;
  listingId: string;
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

/** A conversation row as listed by `GET /api/v1/conversations`. */
export interface ConversationItem {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  lastMessageAt: string;
  createdAt: string;
  listingPublicId: string;
  listingTitle: string;
}

/** A raw conversation row (e.g. from `POST /api/v1/conversations`). */
export interface ConversationRecord {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  lastMessageAt: string;
  createdAt: string;
}

/** A chat message row. */
export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

/** Body for `POST /api/v1/conversations` (`startConversationBodySchema`). */
export interface StartConversationInput {
  listingId: string;
  body: string;
}

/** Result of `POST /api/v1/conversations` — resumed or freshly created thread. */
export interface StartConversationResult {
  conversation: ConversationRecord;
  message: MessageRecord;
}

/** Query parameters for `conversations.messages`. */
export interface ConversationMessagesParams {
  /** Return messages older than this ISO-8601 timestamp (pagination). */
  before?: string;
  /** Page size (1-100, server default 50). */
  limit?: number;
}

/** Body for `POST /api/v1/conversations/{id}/messages`. */
export interface SendMessageInput {
  body: string;
}

/** Result of `POST /api/v1/conversations/{id}/messages`. */
export interface SendMessageResult {
  message: MessageRecord;
}

// ---------------------------------------------------------------------------
// Me (profile + preferences)
// ---------------------------------------------------------------------------

/**
 * User row as serialized over the API (Better Auth user + marketplace
 * extensions; no secrets). Shared by `/api/v1/me` and admin user endpoints.
 */
export interface UserProfileRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: string;
  updatedAt: string;
  handle: string;
  phone: string | null;
  /** Better Auth `phoneNumber()` plugin sign-in number (OTP flows). */
  phoneNumber: string | null;
  phoneNumberVerified: boolean;
  locationCity: string | null;
  bio: string | null;
  kycStatus: KycStatus;
  trustScore: number;
  /** Numeric rating serialized as a string (Postgres `numeric` column). */
  rating: string;
  reviewsCount: number;
  avatarBg: string;
  role: string;
  banned: boolean;
  banReason: string | null;
  banExpires: string | null;
}

/** Payload of `GET /api/v1/me` — profile with embedded preferences. */
export interface MeProfile extends UserProfileRecord {
  preferences: Preferences | null;
}

/** Body for `PATCH /api/v1/me` (`updateMeBodySchema`). */
export interface UpdateMeInput {
  name?: string;
  image?: string | null;
  phone?: string;
  locationCity?: string;
  bio?: string;
  handle?: string;
}

/**
 * A `user_preferences` row (`GET|PATCH /api/v1/me/preferences`). Lazily
 * created server-side from column defaults, so every field is always set.
 */
export interface Preferences {
  userId: string;
  /** ISO-4217-style code from the supported currency set. */
  preferredCurrency: string;
  /** Free-form default location label (e.g. "Addis Ababa, ET"). */
  defaultLocation: string | null;
  /** Marketplace search radius around the default location. */
  searchRadiusKm: number;
  /** Compact card density for listing grids. */
  compactCards: boolean;
  /** Theme preference. */
  theme: "system" | "light" | "dark";
  /** Hide phone number on listings/messages by default. */
  maskPhone: boolean;
  /** Opt into escrow-style flows when available (beta). */
  escrowDefault: boolean;
  /** Price-drop alerts for saved searches and favorites. */
  priceAlerts: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

/** Body for `PATCH /api/v1/me/preferences` (`updatePreferencesBodySchema`). */
export interface UpdatePreferencesInput {
  preferredCurrency?: SupportedCurrency;
  defaultLocation?: string | null;
  searchRadiusKm?: number;
  compactCards?: boolean;
  theme?: "system" | "light" | "dark";
  maskPhone?: boolean;
  escrowDefault?: boolean;
  priceAlerts?: boolean;
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

/** Query for `admin.listings` (mirrors `adminListingsQuerySchema`). */
export interface AdminListingsParams {
  /** Free-text search over title and public id. */
  q?: string;
  status?: ListingStatus;
  /** Category slug filter. */
  category?: string;
  /** Location slug filter. */
  location?: string;
  /** Inclusive risk-score window (0-100). */
  minRisk?: number;
  maxRisk?: number;
  /** 9C-5 assignment facet: `all` (default), `me` (the calling admin), or
   * `unassigned`. */
  assignee?: "all" | "me" | "unassigned";
  sortBy?: "createdAt" | "riskScore" | "priceCents" | "viewsCount";
  sortDir?: "asc" | "desc";
  /** 1-based page number (server default 1). */
  page?: number;
  /** Page size 1-100 (server default 20). */
  pageSize?: number;
  /**
   * Response format: `"json"` (envelope, default) or `"csv"` — with CSV the
   * SDK resolves to the raw CSV string instead of the JSON result.
   */
  format?: "json" | "csv";
}

/** One row of the staff listing table (joined category/location names). */
export interface AdminListingSummary {
  publicId: string;
  title: string;
  status: ListingStatus;
  /** Category display name (joined). */
  category: string;
  /** Location display name (joined; null when the listing has none). */
  location: string | null;
  priceCents: number | null;
  riskScore: number;
  views: number;
  createdAt: string;
  /** Trust-engine reasons attached to the current score. */
  riskReasons?: string[];
  /** Featured placement flags (inline spotlight toggle support). */
  featured?: boolean;
  featuredTier?: FeaturedTier;
  /** Joined seller context (null when the seller was removed). */
  sellerHandle?: string | null;
  sellerKyc?: KycStatus | null;
  sellerTrust?: number | null;
  /** SLA clock: when the listing entered its current status (9C-1). */
  statusChangedAt?: string;
  /** 9C-5 assignment: current moderator id + handle (null = unassigned). */
  assignedToUserId?: string | null;
  assigneeHandle?: string | null;
}

/** SQL facet counts (each excludes its own filter). */
export interface AdminListingsFacets {
  status: Record<string, number>;
  category: Record<string, number>;
  location: Record<string, number>;
}

/** One similar-listing row of the duplicate-detection report. */
export interface SimilarListingMatch {
  id: string;
  publicId: string;
  title: string;
  priceCents: number;
  status: string;
  createdAt: string;
  /** pg_trgm `similarity()` 0–100 (rounded int) vs the inspected title. */
  similarity: number;
  /** True when posted by the SAME seller as the inspected listing. */
  sameSeller: boolean;
  sellerHandle: string | null;
  sellerKycStatus: string | null;
  /** Lifetime audit-trail rows for the match's seller. */
  sellerAuditCount: number;
}

/** Category median price context for the inspected listing. */
export interface ListingPriceContext {
  categoryMedianCents: number;
  /** Inspected price vs the median, in percent (rounded). */
  deltaPct: number;
  direction: "above" | "below" | "at";
}

/** Report for `GET /api/v1/admin/listings/similar` (9C-4). */
export interface ListingSimilarityReport {
  listing: {
    id: string;
    publicId: string;
    title: string;
    priceCents: number;
    status: string;
    createdAt: string;
    sellerHandle: string | null;
  };
  priceContext: ListingPriceContext | null;
  /** Top matches (similarity >= threshold, self excluded), strongest first. */
  matches: SimilarListingMatch[];
  clusterSize: number;
  threshold: number;
}

export interface AdminListingsResult {
  items: AdminListingSummary[];
  /** Live facet counts for the table's faceted pickers (optional). */
  facets?: AdminListingsFacets;
  /** Total matching rows across all pages (from the envelope meta). */
  total?: number;
  page?: number;
  pageSize?: number;
}

/** Attribute-impact report for `GET /api/v1/admin/categories/{id}/impact` (9C-6). */
export interface CategoryAttributeImpact {
  categoryId: string;
  categorySlug: string;
  key: string;
  /** Listings in the category storing the key under `attributes` (any status). */
  total: number;
  /** Subset with a renderable status (approved/sold/pending/flagged). */
  active: number;
}

/** Result of `admin.assignModeration` (9C-5). */
export interface ModerationAssignResult {
  listing: {
    id: string;
    publicId: string;
    status: string;
    statusChangedAt: string;
    assignedToUserId: string | null;
  };
  assignee: { id: string; handle: string } | null;
  action: "assigned" | "unassigned";
}

/**
 * Dashboard aggregates for `GET /api/v1/admin/overview`, all computed in
 * SQL server-side (`generatedAt` rides on the envelope meta).
 */
export interface AdminOverview {
  /** Active GMV: sum of `priceCents` over approved + sold listings. */
  activeGmvCents: number;
  /** Listing counts grouped by status, largest first. */
  statusBreakdown: Array<{ status: ListingStatus; count: number }>;
  /** Depth of the moderation queue (pending + flagged). */
  queueCount: number;
  /** Open community reports. */
  openReports: number;
  /** Share of users with `kycStatus === "verified"` (0-1). */
  kycVerifiedRatio: number;
  /** Top cities by active listing count. */
  cityLiquidity: Array<{ name: string; slug: string; count: number; gmvCents: number }>;
  /** Active listing counts per category. */
  categoryShares: Array<{ slug: string; name: string; count: number; gmvCents: number }>;
  /** Boost (billing ledger) revenue windows. */
  boostRevenue: { "7d": number; "30d": number; "90d": number };
  /** Daily marketplace velocity over the trailing 90 days (oldest first). */
  velocity: Array<{
    /** ISO date (`YYYY-MM-DD`). */
    date: string;
    listings: number;
    revenueCents: number;
    /** Conversation messages sent (inquiry volume). */
    inquiries: number;
  }>;
  /** Risk score histogram over all listings (5 fixed buckets, ascending). */
  riskDistribution: Array<{ bucket: string; count: number }>;
  /** Moderation SLA: queue depth plus item ages in hours. */
  moderationSla: {
    /** Depth of the pending + flagged queue. */
    depth: number;
    /** Mean wait in hours (from `status_changed_at`). */
    avgAgeHours: number;
    /** Oldest queue item in hours. */
    oldestAgeHours: number;
    /** Items waiting longer than 24h (rose SLA band). */
    pendingOver24h: number;
    /** Wait-time histogram: <1h, 1-4h, 4-12h, 12-24h, >24h. */
    waitBands: number[];
    /** Median decision seconds over the trailing 14 days (null = no decisions yet). */
    medianDecisionSeconds: number | null;
    /** Decisions observed for the median window. */
    decisionCount: number;
  };
}

/** Moderation actions (`moderationDecisionBodySchema`, superset of core's). */
export type ModerationAction =
  "approve" | "reject" | "flag" | "pause" | "feature" | "unfeature" | "delete";

/** Body for `admin.decideModeration` (`moderationDecisionBodySchema`). */
export interface ModerationDecision {
  action: ModerationAction;
  /** Moderator note recorded on the audit trail. */
  note?: string;
  /** Featured tier for `action: "feature"` (defaults to `featured`). */
  tier?: BoostTier;
}

/** Result of `admin.decideModeration`. */
export interface ModerationDecisionResult {
  /** Resulting listing row (the removed row for `action: "delete"`). */
  listing: ListingRecord;
  action: ModerationAction;
}

/** One batched moderation decision (`moderationBatchBodySchema` item). */
export interface ModerationBatchItem extends ModerationDecision {
  /** Listing uuid, `AD-xxxxx` public id, or slug. */
  listingId: string;
}

/** Per-decision outcome reported by `admin.bulkModeration`. */
export interface ModerationBatchOutcome {
  listingId: string;
  action: string;
  ok: boolean;
  /** Failure message when `ok` is false. */
  error?: string;
}

/** Result of `admin.bulkModeration` (partial failures reported per item). */
export interface ModerationBatchResult {
  applied: number;
  results: ModerationBatchOutcome[];
}

/** One moderation work-queue item (seller context included). */
export interface ModerationQueueItem {
  id: string;
  publicId: string;
  title: string;
  status: ListingStatus;
  priceCents: number | null;
  currency: string;
  riskScore: number;
  riskReasons: string[];
  featured: boolean;
  createdAt: string;
  /** Category display name (joined). */
  category: string;
  imagesCount: number;
  seller: { handle: string; kycStatus: KycStatus; trustScore: number };
}

/** Result of `admin.moderationQueue` (meta carries the queue depth). */
export interface ModerationQueueResult {
  items: ModerationQueueItem[];
}

/** Query for `admin.users` (mirrors `adminUsersQuerySchema`). */
export interface AdminUsersParams {
  /** Free-text search over name, email, and handle. */
  q?: string;
  role?: "user" | "moderator" | "admin";
  kycStatus?: KycStatus;
  banned?: boolean;
  page?: number;
  pageSize?: number;
}

/** Result of `admin.users` (envelope meta carries total/page/pageSize). */
/** SQL facet counts (each excludes its own filter). */
export interface AdminTableFacets {
  role: Record<string, number>;
  kyc: Record<string, number>;
  banned: Record<string, number>;
}

export interface AdminUsersResult {
  items: UserProfileRecord[];
  /** Live facet counts for the table's faceted pickers (optional). */
  facets?: AdminTableFacets;
  total?: number;
  page?: number;
  pageSize?: number;
}

/** Patch for `admin.updateUser` (`adminUpdateUserBodySchema`, strict). */
export interface AdminUpdateUserInput {
  role?: "user" | "moderator" | "admin";
  /** Trust score 0-100. */
  trustScore?: number;
  locationCity?: string | null;
  bio?: string | null;
}

/** Result of `admin.updateUser` and `admin.verifyKyc`. */
export interface AdminUserResult {
  user: UserProfileRecord;
}

/** Better Auth session row of the investigation payload — the raw
 * `session.token` is deliberately never exposed. */
export interface AdminUserSessionRecord {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: string;
  createdAt: string;
  impersonatedBy: string | null;
}

/** API-key metadata of the investigation payload — never key hashes or
 * permission scopes. */
export interface AdminUserApiKeyRecord {
  id: string;
  name: string | null;
  prefix: string | null;
  start: string | null;
  enabled: boolean;
  lastRequest: string | null;
  createdAt: string;
}

/** Recent listing row of the investigation payload. */
export interface AdminUserListingSummaryRecord {
  publicId: string;
  title: string;
  status: ListingStatus;
  priceCents: number | null;
  riskScore: number;
  createdAt: string;
}

/** Recent abuse report row of the investigation payload. */
export interface AdminUserReportSummaryRecord {
  publicId: string;
  reason: string;
  severity: "low" | "medium" | "high";
  status: "open" | "resolved" | "dismissed";
  listingPublicId: string;
  createdAt: string;
}

/** Recent audit entry touching the investigated user. */
export interface AdminUserAuditRecord {
  publicId: string;
  stream: string;
  action: string;
  summary: string;
  createdAt: string;
}

/** Result of `admin.getUser` (`GET /api/v1/admin/users/{id}`) — everything
 * the `/admin/users` investigation drawer renders in one request. */
export interface AdminUserInvestigation {
  user: UserProfileRecord;
  listingsSummary: {
    counts: Record<string, number>;
    total: number;
    recent: AdminUserListingSummaryRecord[];
  };
  reportsSummary: {
    counts: Record<string, number>;
    total: number;
    recent: AdminUserReportSummaryRecord[];
  };
  auditLogs: AdminUserAuditRecord[];
  sessions: AdminUserSessionRecord[];
  apiKeys: AdminUserApiKeyRecord[];
}

/** Body for `admin.banUser` (`banUserBodySchema`); omit to unban. */
export interface BanUserInput {
  banReason: string;
  /** Optional fixed window; permanent when omitted. */
  banExpiresInDays?: number;
  /** 9C-7: also pull the member's live (approved) listings offline. */
  unlistListings?: boolean;
}

/** Result of `admin.banUser`. */
export interface AdminBanUserResult {
  user: UserProfileRecord;
  /** `true` when banned, `false` when the call lifted the ban. */
  banned: boolean;
  /** 9C-7: approved listings pulled offline when `unlistListings` was set. */
  unlistedCount?: number;
}

/** Result of `admin.revokeUserSessions`. */
export interface AdminRevokeSessionsResult {
  user: UserProfileRecord;
  /** Number of Better Auth sessions revoked for the user. */
  revoked: number;
}

/** Query for `admin.reports` (mirrors `adminReportsQuerySchema`). */
export interface AdminReportsParams {
  status?: ReportStatus;
  severity?: ReportSeverity;
  page?: number;
  pageSize?: number;
}

/** Result of `admin.reports` (envelope meta carries total/page/pageSize). */
export interface AdminReportsResult {
  items: AdminReportRecord[];
  total?: number;
  page?: number;
  pageSize?: number;
}

/** Query for `admin.transactions` (mirrors `adminTransactionsQuerySchema`). */
export interface AdminTransactionsParams {
  /** Boost tier filter (e.g. `featured`). */
  tier?: string;
  status?: "pending" | "paid" | "refunded" | "failed";
  page?: number;
  pageSize?: number;
}

/** Result of `admin.transactions` (envelope meta carries total/page/pageSize). */
export interface AdminTransactionsResult {
  items: AdminTransactionRecord[];
  total?: number;
  page?: number;
  pageSize?: number;
}

/** Query for `admin.auditLogs` (mirrors `adminAuditLogsQuerySchema`). */
export interface AdminAuditLogsParams {
  stream?: "moderation" | "billing" | "trust" | "system" | "mcp";
  /** Free-text search over summary and target. */
  q?: string;
  page?: number;
  pageSize?: number;
}

/** Result of `admin.auditLogs` (envelope meta carries total/page/pageSize). */
export interface AdminAuditLogsResult {
  items: AuditLogRecord[];
  total?: number;
  page?: number;
  pageSize?: number;
}

/** A category row as seen by admins, with its live listing count. */
export interface AdminCategoryRecord {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /** Lucide icon name rendered in the UI. */
  icon: string;
  parentId: string | null;
  postFeeCents: number;
  featuredFeeCents: number;
  isActive: boolean;
  sortOrder: number;
  attributeSchema: CategoryItem["attributeSchema"];
  createdAt: string;
  updatedAt: string;
  /** Live listings in this category (left join + count). */
  listingsCount: number;
}

/** Declarative category attribute definition (`CategoryAttributeDef`). */
export type AdminCategoryAttributeDef = CategoryItem["attributeSchema"][number];

/** Body for `admin.createCategory` (`adminCreateCategoryBodySchema`). */
export interface CreateCategoryInput {
  /** Lowercase kebab-case slug. */
  slug: string;
  name: string;
  description?: string;
  icon?: string;
  postFeeCents?: number;
  featuredFeeCents?: number;
  attributeSchema?: AdminCategoryAttributeDef[];
}

/** Patch for `admin.updateCategory` (`adminUpdateCategoryBodySchema`, strict). */
export interface UpdateCategoryInput {
  name?: string;
  description?: string | null;
  icon?: string;
  postFeeCents?: number;
  featuredFeeCents?: number;
  isActive?: boolean;
  attributeSchema?: AdminCategoryAttributeDef[];
}

/** Result of `admin.createCategory` and `admin.updateCategory`. */
export interface AdminCategoryResult {
  category: AdminCategoryRecord;
}

/** Result of `admin.categories` (envelope meta carries the total). */
export interface AdminCategoriesResult {
  items: AdminCategoryRecord[];
}

/** Body for `admin.resolveReport` (`resolveReportBodySchema`). */
export interface ResolveReportInput {
  status: "resolved" | "dismissed";
  resolutionNote?: string;
}

/** Result of `admin.resolveReport`. */
export interface AdminResolveReportResult {
  report: ReportRecord;
}

/** A billing ledger row (featured boosts, future escrow flows). */
export interface TransactionRecord {
  id: string;
  /** Human-facing reference, e.g. `TX-7801`. */
  publicId: string;
  listingId: string | null;
  userId: string;
  tier: string;
  amountCents: number;
  currency: string;
  status: "pending" | "paid" | "refunded" | "failed";
  createdAt: string;
}

/** An append-only audit trail row. */
export interface AuditLogRecord {
  id: string;
  publicId: string;
  stream: "moderation" | "billing" | "trust" | "system" | "mcp";
  actorId: string | null;
  actorLabel: string;
  action: string;
  summary: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

/** Joined display columns the admin reports table adds to a report row. */
export interface AdminReportRecord extends ReportRecord {
  /** Joined reported listing public id (e.g. `AD-4821`). */
  listingPublicId: string | null;
  /** Joined reported listing title. */
  listingTitle: string | null;
  /** Joined reporter handle (e.g. `@elena`). */
  reporterHandle: string | null;
}

/** Joined display columns the admin billing table adds to a ledger row. */
export interface AdminTransactionRecord extends TransactionRecord {
  /** Joined boosted listing public id (null when the listing was removed). */
  listingPublicId: string | null;
  /** Joined payer handle (e.g. `@dawit`). */
  userHandle: string | null;
}

/** Outgoing webhook event names (`WEBHOOK_EVENTS` in core). */
export type WebhookEventName =
  | "listing.created"
  | "listing.flagged"
  | "listing.moderated"
  | "report.created"
  | "boost.paid"
  | "kyc.verified";

/** Body for `admin.createWebhook` (`webhookBodySchema`). */
export interface WebhookInput {
  url: string;
  events: WebhookEventName[];
  isActive?: boolean;
}

/** Patch for `admin.updateWebhook` (`webhookUpdateBodySchema`). */
export interface WebhookUpdateInput {
  url?: string;
  events?: WebhookEventName[];
  isActive?: boolean;
}

/** A webhook subscription row (HMAC-SHA256 signed deliveries). */
export interface WebhookRecord {
  id: string;
  /** Human-facing reference, e.g. `WH-101`. */
  publicId: string;
  url: string;
  /** Signing secret shared with the subscriber. */
  secret: string;
  events: WebhookEventName[];
  isActive: boolean;
  deliveriesCount: number;
  lastDeliveredAt: string | null;
  createdAt: string;
}

/** Result of `admin.deleteWebhook`. */
export interface DeleteWebhookResult {
  deleted: boolean;
  id: string;
}

/** Result of `admin.pingWebhook` (test delivery outcome). */
export interface WebhookPingResult {
  ok: boolean;
  /** HTTP status the webhook endpoint answered with, when reachable. */
  statusCode?: number;
  /** Failure reason when the delivery could not be attempted. */
  error?: string | null;
}

/** One row of the `webhook_deliveries` ledger (Phase 9C). */
export interface WebhookDeliveryRecord {
  id: string;
  /** Event name (`listing.created`, `ping`, …). */
  event: string;
  /** 1 = first dispatch; retries increment. */
  attempt: number;
  ok: boolean;
  /** HTTP status of the subscriber response (null on timeout/network). */
  statusCode: number | null;
  latencyMs: number | null;
  /** Signed request payload (may be a truncation marker for huge bodies). */
  requestPayload: Record<string, unknown> | null;
  /** Subscriber response body (truncated to 2 KB server-side). */
  responseBody: string | null;
  /** Timeout / network / HTTP failure text (null on success). */
  errorText: string | null;
  createdAt: string;
}

/** Success-rate summary for one webhook's delivery ledger. */
export interface WebhookDeliverySummary {
  totalDeliveries: number;
  successful: number;
  failed: number;
  /** `successful / totalDeliveries` (1 when no deliveries yet). */
  successRate: number;
  lastAttemptAt: string | null;
}

/** Result of `admin.webhookDeliveries` (summary rides on the envelope meta). */
export interface WebhookDeliveriesResult {
  items: WebhookDeliveryRecord[];
  summary?: WebhookDeliverySummary;
  total?: number;
  page?: number;
  pageSize?: number;
}

export interface WebhookDeliveriesParams {
  /** 1-based page (default 1). */
  page?: number;
  /** Page size 1-50 (default 10). */
  pageSize?: number;
}

/** Result of `admin.retryWebhookDelivery` — the NEW ledger row. */
export interface WebhookDeliveryRetryResult {
  ok: boolean;
  statusCode: number | null;
  delivery: WebhookDeliveryRecord;
}

/** Governance settings singleton (`platform_settings` row). */
export interface PlatformSettingsRecord {
  id: string;
  siteName: string;
  autoApproveVerified: boolean;
  priceAnomalyGuard: boolean;
  escrowBeta: boolean;
  requirePhoneVerify: boolean;
  moderationMode: "auto_approve" | "risk_gated" | "manual_review";
  maxImagesPerListing: number;
  listingExpiryDays: number;
  defaultCurrency: string;
  supportedCurrencies: string[];
  updatedAt: string;
}

/** Patch for `admin.updateSettings` (`settingsUpdateBodySchema`). */
export interface SettingsUpdateInput {
  siteName?: string;
  autoApproveVerified?: boolean;
  priceAnomalyGuard?: boolean;
  escrowBeta?: boolean;
  requirePhoneVerify?: boolean;
  moderationMode?: "auto_approve" | "risk_gated" | "manual_review";
  maxImagesPerListing?: number;
  listingExpiryDays?: number;
  defaultCurrency?: SupportedCurrency;
}

/** Body for `admin.publishAnnouncement` (`announcementBodySchema`). */
export interface AnnouncementInput {
  text: string;
  variant?: "nebula" | "royal" | "aurora";
  isActive?: boolean;
}

/** Result of `admin.publishAnnouncement`. */
export interface PublishAnnouncementResult {
  announcement: AnnouncementRecord;
}
