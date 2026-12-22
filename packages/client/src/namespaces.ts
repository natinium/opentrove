/**
 * SDK namespace factories.
 *
 * Each namespace (listings, categories, locations, currencies,
 * announcements, favorites, conversations, me, admin, plugins) is a plain
 * object of async methods built over the shared {@link Transport}. Methods
 * return the envelope's `data` payload directly; the only exception is
 * `listings.searchPage`, which returns the full {@link Page} (items + meta)
 * for cursor-driven pagination.
 *
 * Paths mirror the canonical REST API v1 contract; dynamic segments are
 * URL-encoded so public ids like `AD-4821` travel safely.
 */

import type { QueryValue, RequestOptions, Transport } from "./http";
import type {
  ActiveAnnouncement,
  AddFavoriteResult,
  AdminAuditLogsParams,
  AdminAuditLogsResult,
  AdminBanUserResult,
  AdminCategoriesResult,
  AdminCategoryResult,
  AdminListingsParams,
  AdminListingsResult,
  AdminOverview,
  AdminReportsParams,
  AdminReportsResult,
  AdminResolveReportResult,
  AdminRevokeSessionsResult,
  AdminTransactionsParams,
  AdminTransactionsResult,
  AdminUpdateUserInput,
  AdminUserInvestigation,
  AdminUserResult,
  AdminUsersParams,
  AdminUsersResult,
  AnnouncementInput,
  BanUserInput,
  BoostListingResult,
  BoostTier,
  CategoryAttributeImpact,
  CategoryItem,
  ConversationItem,
  ConversationMessagesParams,
  CreateCategoryInput,
  CreateListingInput,
  CreateListingResult,
  CurrencyRates,
  DeleteListingResult,
  DeleteWebhookResult,
  FavoriteItem,
  GetListingOptions,
  KycStatus,
  ListingDetail,
  ListingSearchItem,
  ListingSimilarityReport,
  LocationItem,
  MeProfile,
  MessageRecord,
  ModerationAssignResult,
  ModerationBatchItem,
  ModerationBatchResult,
  ModerationDecision,
  ModerationDecisionResult,
  ModerationQueueResult,
  Page,
  PlatformSettingsRecord,
  PluginHttpMethod,
  Preferences,
  PublishAnnouncementResult,
  RemoveFavoriteResult,
  ReportListingInput,
  ReportListingResult,
  ResolveReportInput,
  SearchListingsParams,
  SendMessageInput,
  SendMessageResult,
  SettingsUpdateInput,
  StartConversationInput,
  StartConversationResult,
  UpdateCategoryInput,
  UpdateListingInput,
  UpdateListingResult,
  UpdateMeInput,
  UpdatePreferencesInput,
  WebhookDeliveriesParams,
  WebhookDeliveriesResult,
  WebhookDeliveryRecord,
  WebhookDeliveryRetryResult,
  WebhookInput,
  WebhookPingResult,
  WebhookRecord,
  WebhookUpdateInput,
} from "./types";

// ---------------------------------------------------------------------------
// Listings
// ---------------------------------------------------------------------------

/** Storefront listing operations (search, detail, CRUD, boosts, reports). */
export interface ListingsNamespace {
  /**
   * Searches approved listings (`GET /api/v1/listings`). Resolves to the
   * result items; use {@link ListingsNamespace.searchPage} when you also
   * need pagination meta (`total`, `nextCursor`).
   */
  search(params?: SearchListingsParams): Promise<ListingSearchItem[]>;

  /**
   * Like {@link ListingsNamespace.search}, but resolves to the full
   * {@link Page} — `{ items, meta }` — where `meta.nextCursor` feeds the
   * next call's `cursor` param and `meta.total` powers result counts.
   */
  searchPage(params?: SearchListingsParams): Promise<Page<ListingSearchItem>>;

  /**
   * Fetches one listing (`GET /api/v1/listings/{id}`) by uuid, `publicId`
   * (e.g. `AD-4821`), or slug. Pass `trackView: true` to count the fetch
   * toward `views_count` (opt-in so prefetches stay free).
   */
  get(idOrPublicIdOrSlug: string, options?: GetListingOptions): Promise<ListingDetail>;

  /**
   * Creates a listing through the full plugin pipeline
   * (`POST /api/v1/listings`; trust scoring, boost ledgers, webhooks).
   */
  create(body: CreateListingInput): Promise<CreateListingResult>;

  /** Edits an owned (or staff-managed) listing (`PATCH /api/v1/listings/{id}`). */
  update(id: string, patch: UpdateListingInput): Promise<UpdateListingResult>;

  /** Removes an owned (or staff-managed) listing (`DELETE /api/v1/listings/{id}`). */
  delete(id: string): Promise<DeleteListingResult>;

  /**
   * Upgrades an owned listing to a paid featured tier
   * (`POST /api/v1/listings/{id}/boost`). Only approved listings can boost.
   */
  boost(id: string, tier: BoostTier): Promise<BoostListingResult>;

  /** Files a community abuse report (`POST /api/v1/listings/{id}/report`). */
  report(id: string, body: ReportListingInput): Promise<ReportListingResult>;
}

/** Maps {@link SearchListingsParams} onto the wire query (fixed key order). */
function searchQuery(params: SearchListingsParams | undefined): Record<string, QueryValue> {
  return {
    q: params?.q,
    category: params?.category,
    location: params?.location,
    condition: params?.condition,
    minPrice: params?.minPrice,
    maxPrice: params?.maxPrice,
    verifiedOnly: params?.verifiedOnly,
    sellerId: params?.sellerId,
    mine: params?.mine,
    attributes: params?.attributes,
    sort: params?.sort,
    limit: params?.limit,
    cursor: params?.cursor,
  };
}

/** URL-encodes a single dynamic path segment. */
function segment(value: string): string {
  return encodeURIComponent(value);
}

export function createListingsNamespace(transport: Transport): ListingsNamespace {
  return {
    async search(params?: SearchListingsParams): Promise<ListingSearchItem[]> {
      const { data } = await transport.request<ListingSearchItem[]>("GET", "/listings", {
        query: searchQuery(params),
      });
      return data;
    },

    async searchPage(params?: SearchListingsParams): Promise<Page<ListingSearchItem>> {
      const { data, meta } = await transport.request<ListingSearchItem[]>("GET", "/listings", {
        query: searchQuery(params),
      });
      return { items: data, meta };
    },

    async get(idOrPublicIdOrSlug: string, options?: GetListingOptions): Promise<ListingDetail> {
      const { data } = await transport.request<ListingDetail>(
        "GET",
        `/listings/${segment(idOrPublicIdOrSlug)}`,
        { query: { trackView: options?.trackView } },
      );
      return data;
    },

    async create(body: CreateListingInput): Promise<CreateListingResult> {
      const { data } = await transport.request<CreateListingResult>("POST", "/listings", {
        body,
      });
      return data;
    },

    async update(id: string, patch: UpdateListingInput): Promise<UpdateListingResult> {
      const { data } = await transport.request<UpdateListingResult>(
        "PATCH",
        `/listings/${segment(id)}`,
        { body: patch },
      );
      return data;
    },

    async delete(id: string): Promise<DeleteListingResult> {
      const { data } = await transport.request<DeleteListingResult>(
        "DELETE",
        `/listings/${segment(id)}`,
      );
      return data;
    },

    async boost(id: string, tier: BoostTier): Promise<BoostListingResult> {
      const { data } = await transport.request<BoostListingResult>(
        "POST",
        `/listings/${segment(id)}/boost`,
        { body: { tier } },
      );
      return data;
    },

    async report(id: string, body: ReportListingInput): Promise<ReportListingResult> {
      const { data } = await transport.request<ReportListingResult>(
        "POST",
        `/listings/${segment(id)}/report`,
        { body },
      );
      return data;
    },
  };
}

// ---------------------------------------------------------------------------
// Catalog, currencies, announcements
// ---------------------------------------------------------------------------

/** Public category catalog. */
export interface CategoriesNamespace {
  /** Lists active categories ordered for the storefront (`GET /api/v1/categories`). */
  list(): Promise<CategoryItem[]>;
}

export function createCategoriesNamespace(transport: Transport): CategoriesNamespace {
  return {
    async list(): Promise<CategoryItem[]> {
      const { data } = await transport.request<CategoryItem[]>("GET", "/categories");
      return data;
    },
  };
}

/** Public marketplace locations. */
export interface LocationsNamespace {
  /** Lists active locations (`GET /api/v1/locations`). */
  list(): Promise<LocationItem[]>;
}

export function createLocationsNamespace(transport: Transport): LocationsNamespace {
  return {
    async list(): Promise<LocationItem[]> {
      const { data } = await transport.request<LocationItem[]>("GET", "/locations");
      return data;
    },
  };
}

/** Currency conversion data. */
export interface CurrenciesNamespace {
  /** Fetches supported currencies with USD conversion rates (`GET /api/v1/currencies/rates`). */
  rates(): Promise<CurrencyRates>;
}

export function createCurrenciesNamespace(transport: Transport): CurrenciesNamespace {
  return {
    async rates(): Promise<CurrencyRates> {
      const { data } = await transport.request<CurrencyRates>("GET", "/currencies/rates");
      return data;
    },
  };
}

/** Storefront announcements. */
export interface AnnouncementsNamespace {
  /** Fetches the live notice-bar announcement (`GET /api/v1/announcements/active`). */
  active(): Promise<ActiveAnnouncement>;
}

export function createAnnouncementsNamespace(transport: Transport): AnnouncementsNamespace {
  return {
    async active(): Promise<ActiveAnnouncement> {
      const { data } = await transport.request<ActiveAnnouncement>("GET", "/announcements/active");
      return data;
    },
  };
}

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------

/** Saved listings for the authenticated buyer. */
export interface FavoritesNamespace {
  /** Lists the actor's saved listings (`GET /api/v1/favorites`). */
  list(): Promise<FavoriteItem[]>;

  /** Saves a listing (`POST /api/v1/favorites`). Idempotent. */
  add(listingId: string): Promise<AddFavoriteResult>;

  /** Removes a saved listing (`DELETE /api/v1/favorites/{listingId}`). */
  remove(listingId: string): Promise<RemoveFavoriteResult>;
}

export function createFavoritesNamespace(transport: Transport): FavoritesNamespace {
  return {
    async list(): Promise<FavoriteItem[]> {
      const { data } = await transport.request<FavoriteItem[]>("GET", "/favorites");
      return data;
    },

    async add(listingId: string): Promise<AddFavoriteResult> {
      const { data } = await transport.request<AddFavoriteResult>("POST", "/favorites", {
        body: { listingId },
      });
      return data;
    },

    async remove(listingId: string): Promise<RemoveFavoriteResult> {
      const { data } = await transport.request<RemoveFavoriteResult>(
        "DELETE",
        `/favorites/${segment(listingId)}`,
      );
      return data;
    },
  };
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

/** Buyer/seller messaging threads. */
export interface ConversationsNamespace {
  /** Lists the actor's conversations with listing context (`GET /api/v1/conversations`). */
  list(): Promise<ConversationItem[]>;

  /**
   * Starts (or resumes) a conversation on a listing with an opening
   * message (`POST /api/v1/conversations`). Buyers cannot message their own
   * listings.
   */
  create(body: StartConversationInput): Promise<StartConversationResult>;

  /**
   * Fetches the message history of one conversation
   * (`GET /api/v1/conversations/{id}/messages`).
   */
  messages(id: string, params?: ConversationMessagesParams): Promise<MessageRecord[]>;

  /** Appends a message to a conversation (`POST /api/v1/conversations/{id}/messages`). */
  sendMessage(id: string, body: SendMessageInput): Promise<SendMessageResult>;
}

export function createConversationsNamespace(transport: Transport): ConversationsNamespace {
  return {
    async list(): Promise<ConversationItem[]> {
      const { data } = await transport.request<ConversationItem[]>("GET", "/conversations");
      return data;
    },

    async create(body: StartConversationInput): Promise<StartConversationResult> {
      const { data } = await transport.request<StartConversationResult>("POST", "/conversations", {
        body,
      });
      return data;
    },

    async messages(id: string, params?: ConversationMessagesParams): Promise<MessageRecord[]> {
      const { data } = await transport.request<MessageRecord[]>(
        "GET",
        `/conversations/${segment(id)}/messages`,
        { query: { before: params?.before, limit: params?.limit } },
      );
      return data;
    },

    async sendMessage(id: string, body: SendMessageInput): Promise<SendMessageResult> {
      const { data } = await transport.request<SendMessageResult>(
        "POST",
        `/conversations/${segment(id)}/messages`,
        { body },
      );
      return data;
    },
  };
}

// ---------------------------------------------------------------------------
// Me (profile + preferences)
// ---------------------------------------------------------------------------

/** The authenticated actor's profile and storefront preferences. */
export interface MeNamespace {
  /** Fetches the actor's profile with embedded preferences (`GET /api/v1/me`). */
  get(): Promise<MeProfile>;

  /** Edits the actor's own profile fields (`PATCH /api/v1/me`). */
  update(patch: UpdateMeInput): Promise<MeProfile>;

  /** Fetches the actor's storefront preferences (`GET /api/v1/me/preferences`). */
  getPreferences(): Promise<Preferences>;

  /** Partially updates preferences (`PATCH /api/v1/me/preferences`). */
  updatePreferences(patch: UpdatePreferencesInput): Promise<Preferences>;
}

export function createMeNamespace(transport: Transport): MeNamespace {
  return {
    async get(): Promise<MeProfile> {
      const { data } = await transport.request<MeProfile>("GET", "/me");
      return data;
    },

    async update(patch: UpdateMeInput): Promise<MeProfile> {
      const { data } = await transport.request<MeProfile>("PATCH", "/me", { body: patch });
      return data;
    },

    async getPreferences(): Promise<Preferences> {
      const { data } = await transport.request<Preferences>("GET", "/me/preferences");
      return data;
    },

    async updatePreferences(patch: UpdatePreferencesInput): Promise<Preferences> {
      const { data } = await transport.request<Preferences>("PATCH", "/me/preferences", {
        body: patch,
      });
      return data;
    },
  };
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

/**
 * Admin operations surface (requires an admin/moderator actor).
 *
 * List methods (`listings`, `moderationQueue`, `users`, `reports`,
 * `transactions`, `auditLogs`, `categories`) resolve to their envelope
 * `data` payload — an `{ items }` object — while `total`/`page`/`pageSize`
 * ride on the envelope meta; page-based pagination runs through the
 * `page`/`pageSize` query parameters.
 */
export interface AdminNamespace {
  /** Platform-wide counters for the admin dashboard (`GET /api/v1/admin/overview`). */
  overview(): Promise<AdminOverview>;

  /**
   * Exports the listings table (`GET /api/v1/admin/listings`). With
   * `format: "csv"` the promise resolves to the raw CSV string; the JSON
   * default resolves to the paginated {@link AdminListingsResult}.
   */
  listings(params?: AdminListingsParams): Promise<AdminListingsResult | string>;

  /** Duplicate-detection and price-context report for one listing
   * (`GET /api/v1/admin/listings/similar`): top pg_trgm matches with
   * same-seller flags and seller audit counts, plus the category median
   * price delta. */
  listingSimilarity(id: string, params?: { threshold?: number }): Promise<ListingSimilarityReport>;

  /** Opens the moderation work queue (`GET /api/v1/admin/moderation`). */
  moderationQueue(): Promise<ModerationQueueResult>;

  /**
   * Applies a single moderation decision with an audit trail
   * (`POST /api/v1/admin/moderation/{id}/decide`).
   */
  decideModeration(id: string, body: ModerationDecision): Promise<ModerationDecisionResult>;

  /**
   * Applies up to 50 decisions in one ACID transaction
   * (`POST /api/v1/admin/moderation/bulk`); partial failures are reported
   * per item.
   */
  bulkModeration(decisions: ModerationBatchItem[]): Promise<ModerationBatchResult>;

  /** Assigns (or with `assigneeId: null` unassigns) a listing to an
   * admin/moderator (`POST /api/v1/admin/moderation/{id}/assign`); audited
   * on the moderation stream. */
  assignModeration(id: string, assigneeId: string | null): Promise<ModerationAssignResult>;

  /** Lists platform users (`GET /api/v1/admin/users`). */
  users(params?: AdminUsersParams): Promise<AdminUsersResult>;

  /** Revokes ONE Better Auth session of a user
   * (`DELETE /api/v1/admin/users/{id}/sessions/{sessionId}`). */
  revokeUserSession(id: string, sessionId: string): Promise<AdminBanUserResult>;

  /** Full investigation payload for the `/admin/users` drawer
   * (`GET /api/v1/admin/users/{id}`): profile, listings summary, reports,
   * audit trail, active sessions (never tokens) and API-key metadata
   * (never hashes). */
  getUser(id: string): Promise<AdminUserInvestigation>;

  /** Patches a user's governance fields (`PATCH /api/v1/admin/users/{id}`). */
  updateUser(id: string, patch: AdminUpdateUserInput): Promise<AdminUserResult>;

  /** Sets a user's KYC status (`POST /api/v1/admin/users/{id}/kyc`). */
  verifyKyc(id: string, status: KycStatus): Promise<AdminUserResult>;

  /**
   * Bans a user (`POST /api/v1/admin/users/{id}/ban`); omitting `body`
   * lifts the ban.
   */
  banUser(id: string, body?: BanUserInput): Promise<AdminBanUserResult>;

  /**
   * Revokes all of a user's Better Auth sessions
   * (`POST /api/v1/admin/users/{id}/revoke-sessions`).
   */
  revokeUserSessions(id: string): Promise<AdminRevokeSessionsResult>;

  /** Lists all categories including inactive ones (`GET /api/v1/admin/categories`). */
  categories(): Promise<AdminCategoriesResult>;

  /** Creates a category (`POST /api/v1/admin/categories`). */
  createCategory(body: CreateCategoryInput): Promise<AdminCategoryResult>;

  /** Patches a category (`PATCH /api/v1/admin/categories/{id}`). */
  updateCategory(id: string, patch: UpdateCategoryInput): Promise<AdminCategoryResult>;

  /** Attribute-impact report for the schema builder guard (`GET
   * /api/v1/admin/categories/{id}/impact`): listings storing `key` under
   * the dynamic `attributes` jsonb, total and renderable-active. */
  categoryImpact(id: string, key: string): Promise<CategoryAttributeImpact>;

  /** Lists community reports (`GET /api/v1/admin/reports`). */
  reports(params?: AdminReportsParams): Promise<AdminReportsResult>;

  /** Resolves or dismisses a report (`PATCH /api/v1/admin/reports/{id}`). */
  resolveReport(id: string, body: ResolveReportInput): Promise<AdminResolveReportResult>;

  /** Lists billing ledger entries (`GET /api/v1/admin/transactions`). */
  transactions(params?: AdminTransactionsParams): Promise<AdminTransactionsResult>;

  /** Lists audit trail entries (`GET /api/v1/admin/audit-logs`). */
  auditLogs(params?: AdminAuditLogsParams): Promise<AdminAuditLogsResult>;

  /** Lists outgoing webhook subscriptions (`GET /api/v1/admin/webhooks`). */
  webhooks(): Promise<WebhookRecord[]>;

  /** Creates a webhook subscription (`POST /api/v1/admin/webhooks`). */
  createWebhook(body: WebhookInput): Promise<WebhookRecord>;

  /** Patches a webhook subscription (`PATCH /api/v1/admin/webhooks/{id}`). */
  updateWebhook(id: string, patch: WebhookUpdateInput): Promise<WebhookRecord>;

  /** Deletes a webhook subscription (`DELETE /api/v1/admin/webhooks/{id}`). */
  deleteWebhook(id: string): Promise<DeleteWebhookResult>;

  /** Sends a test delivery to a webhook (`POST /api/v1/admin/webhooks/{id}/ping`). */
  pingWebhook(id: string): Promise<WebhookPingResult>;

  /** Lists one webhook's delivery ledger with its success-rate summary (`GET /api/v1/admin/webhooks/{id}/deliveries`). */
  webhookDeliveries(id: string, params?: WebhookDeliveriesParams): Promise<WebhookDeliveriesResult>;

  /** Re-signs and re-sends a stored delivery, creating a new ledger attempt (`POST /api/v1/admin/webhooks/{id}/deliveries/{deliveryId}/retry`). */
  retryWebhookDelivery(id: string, deliveryId: string): Promise<WebhookDeliveryRetryResult>;

  /** Reads the governance settings singleton (`GET /api/v1/admin/settings`). */
  settings(): Promise<PlatformSettingsRecord>;

  /** Patches the governance settings singleton (`PATCH /api/v1/admin/settings`). */
  updateSettings(patch: SettingsUpdateInput): Promise<PlatformSettingsRecord>;

  /**
   * Publishes a new storefront announcement and deactivates the previous
   * one (`POST /api/v1/admin/announcements`).
   */
  publishAnnouncement(body: AnnouncementInput): Promise<PublishAnnouncementResult>;
}

/** Maps `AdminListingsParams` onto the wire query (fixed key order). */
function adminListingsQuery(params: AdminListingsParams | undefined): Record<string, QueryValue> {
  return {
    q: params?.q,
    status: params?.status,
    category: params?.category,
    location: params?.location,
    minRisk: params?.minRisk,
    maxRisk: params?.maxRisk,
    assignee: params?.assignee,
    sortBy: params?.sortBy,
    sortDir: params?.sortDir,
    page: params?.page,
    pageSize: params?.pageSize,
    format: params?.format,
  };
}

/** Maps `AdminUsersParams` onto the wire query. */
function adminUsersQuery(params: AdminUsersParams | undefined): Record<string, QueryValue> {
  return {
    q: params?.q,
    role: params?.role,
    kycStatus: params?.kycStatus,
    banned: params?.banned,
    page: params?.page,
    pageSize: params?.pageSize,
  };
}

export function createAdminNamespace(transport: Transport): AdminNamespace {
  return {
    async overview(): Promise<AdminOverview> {
      const { data } = await transport.request<AdminOverview>("GET", "/admin/overview");
      return data;
    },

    async listings(params?: AdminListingsParams): Promise<AdminListingsResult | string> {
      const query = adminListingsQuery(params);
      if (params?.format === "csv") {
        return await transport.requestText("GET", "/admin/listings", { query });
      }
      const { data, meta } = await transport.request<AdminListingsResult>(
        "GET",
        "/admin/listings",
        {
          query,
        },
      );
      return { ...data, total: meta?.total, page: meta?.page, pageSize: meta?.pageSize };
    },

    async moderationQueue(): Promise<ModerationQueueResult> {
      const { data } = await transport.request<ModerationQueueResult>("GET", "/admin/moderation");
      return data;
    },

    async listingSimilarity(
      id: string,
      params?: { threshold?: number },
    ): Promise<ListingSimilarityReport> {
      const { data } = await transport.request<ListingSimilarityReport>(
        "GET",
        "/admin/listings/similar",
        {
          query: { id, threshold: params?.threshold },
        },
      );
      return data;
    },

    async decideModeration(
      id: string,
      body: ModerationDecision,
    ): Promise<ModerationDecisionResult> {
      const { data } = await transport.request<ModerationDecisionResult>(
        "POST",
        `/admin/moderation/${segment(id)}/decide`,
        { body },
      );
      return data;
    },

    async bulkModeration(decisions: ModerationBatchItem[]): Promise<ModerationBatchResult> {
      const { data } = await transport.request<ModerationBatchResult>(
        "POST",
        "/admin/moderation/bulk",
        { body: { decisions } },
      );
      return data;
    },

    async categoryImpact(id: string, key: string): Promise<CategoryAttributeImpact> {
      const { data } = await transport.request<CategoryAttributeImpact>(
        "GET",
        `/admin/categories/${segment(id)}/impact`,
        { query: { key } },
      );
      return data;
    },

    async assignModeration(id: string, assigneeId: string | null): Promise<ModerationAssignResult> {
      const { data } = await transport.request<ModerationAssignResult>(
        "POST",
        `/admin/moderation/${segment(id)}/assign`,
        { body: { assigneeId } },
      );
      return data;
    },

    async revokeUserSession(id: string, sessionId: string): Promise<AdminBanUserResult> {
      const { data } = await transport.request<AdminBanUserResult>(
        "DELETE",
        `/admin/users/${segment(id)}/sessions/${segment(sessionId)}`,
      );
      return data;
    },

    async getUser(id: string): Promise<AdminUserInvestigation> {
      const { data } = await transport.request<AdminUserInvestigation>(
        "GET",
        `/admin/users/${segment(id)}`,
      );
      return data;
    },

    async users(params?: AdminUsersParams): Promise<AdminUsersResult> {
      const { data, meta } = await transport.request<AdminUsersResult>("GET", "/admin/users", {
        query: adminUsersQuery(params),
      });
      return { ...data, total: meta?.total, page: meta?.page, pageSize: meta?.pageSize };
    },

    async updateUser(id: string, patch: AdminUpdateUserInput): Promise<AdminUserResult> {
      const { data } = await transport.request<AdminUserResult>(
        "PATCH",
        `/admin/users/${segment(id)}`,
        { body: patch },
      );
      return data;
    },

    async verifyKyc(id: string, status: KycStatus): Promise<AdminUserResult> {
      const { data } = await transport.request<AdminUserResult>(
        "POST",
        `/admin/users/${segment(id)}/kyc`,
        { body: { status } },
      );
      return data;
    },

    async banUser(id: string, body?: BanUserInput): Promise<AdminBanUserResult> {
      const { data } = await transport.request<AdminBanUserResult>(
        "POST",
        `/admin/users/${segment(id)}/ban`,
        body !== undefined ? { body } : undefined,
      );
      return data;
    },

    async revokeUserSessions(id: string): Promise<AdminRevokeSessionsResult> {
      const { data } = await transport.request<AdminRevokeSessionsResult>(
        "POST",
        `/admin/users/${segment(id)}/revoke-sessions`,
      );
      return data;
    },

    async categories(): Promise<AdminCategoriesResult> {
      const { data } = await transport.request<AdminCategoriesResult>("GET", "/admin/categories");
      return data;
    },

    async createCategory(body: CreateCategoryInput): Promise<AdminCategoryResult> {
      const { data } = await transport.request<AdminCategoryResult>("POST", "/admin/categories", {
        body,
      });
      return data;
    },

    async updateCategory(id: string, patch: UpdateCategoryInput): Promise<AdminCategoryResult> {
      const { data } = await transport.request<AdminCategoryResult>(
        "PATCH",
        `/admin/categories/${segment(id)}`,
        { body: patch },
      );
      return data;
    },

    async reports(params?: AdminReportsParams): Promise<AdminReportsResult> {
      const { data, meta } = await transport.request<AdminReportsResult>("GET", "/admin/reports", {
        query: {
          status: params?.status,
          severity: params?.severity,
          page: params?.page,
          pageSize: params?.pageSize,
        },
      });
      return { ...data, total: meta?.total, page: meta?.page, pageSize: meta?.pageSize };
    },

    async resolveReport(id: string, body: ResolveReportInput): Promise<AdminResolveReportResult> {
      const { data } = await transport.request<AdminResolveReportResult>(
        "PATCH",
        `/admin/reports/${segment(id)}`,
        { body },
      );
      return data;
    },

    async transactions(params?: AdminTransactionsParams): Promise<AdminTransactionsResult> {
      const { data, meta } = await transport.request<AdminTransactionsResult>(
        "GET",
        "/admin/transactions",
        {
          query: {
            tier: params?.tier,
            status: params?.status,
            page: params?.page,
            pageSize: params?.pageSize,
          },
        },
      );
      return { ...data, total: meta?.total, page: meta?.page, pageSize: meta?.pageSize };
    },

    async auditLogs(params?: AdminAuditLogsParams): Promise<AdminAuditLogsResult> {
      const { data, meta } = await transport.request<AdminAuditLogsResult>(
        "GET",
        "/admin/audit-logs",
        {
          query: {
            stream: params?.stream,
            q: params?.q,
            page: params?.page,
            pageSize: params?.pageSize,
          },
        },
      );
      return { ...data, total: meta?.total, page: meta?.page, pageSize: meta?.pageSize };
    },

    async webhooks(): Promise<WebhookRecord[]> {
      const { data } = await transport.request<WebhookRecord[]>("GET", "/admin/webhooks");
      return data;
    },

    async createWebhook(body: WebhookInput): Promise<WebhookRecord> {
      const { data } = await transport.request<WebhookRecord>("POST", "/admin/webhooks", {
        body,
      });
      return data;
    },

    async updateWebhook(id: string, patch: WebhookUpdateInput): Promise<WebhookRecord> {
      const { data } = await transport.request<WebhookRecord>(
        "PATCH",
        `/admin/webhooks/${segment(id)}`,
        { body: patch },
      );
      return data;
    },

    async deleteWebhook(id: string): Promise<DeleteWebhookResult> {
      const { data } = await transport.request<DeleteWebhookResult>(
        "DELETE",
        `/admin/webhooks/${segment(id)}`,
      );
      return data;
    },

    async pingWebhook(id: string): Promise<WebhookPingResult> {
      const { data } = await transport.request<WebhookPingResult>(
        "POST",
        `/admin/webhooks/${segment(id)}/ping`,
      );
      return data;
    },

    async webhookDeliveries(
      id: string,
      params?: WebhookDeliveriesParams,
    ): Promise<WebhookDeliveriesResult> {
      const query: Record<string, QueryValue> = {};
      if (params?.page !== undefined) query.page = params.page;
      if (params?.pageSize !== undefined) query.pageSize = params.pageSize;
      const { data, meta } = await transport.request<WebhookDeliveryRecord[]>(
        "GET",
        `/admin/webhooks/${segment(id)}/deliveries`,
        { query },
      );
      const summary = meta?.deliveriesSummary as WebhookDeliveriesResult["summary"] | undefined;
      return {
        items: data,
        ...(summary ? { summary } : {}),
        total: meta?.total,
        page: meta?.page,
        pageSize: meta?.pageSize,
      };
    },

    async retryWebhookDelivery(
      id: string,
      deliveryId: string,
    ): Promise<WebhookDeliveryRetryResult> {
      const { data } = await transport.request<WebhookDeliveryRetryResult>(
        "POST",
        `/admin/webhooks/${segment(id)}/deliveries/${segment(deliveryId)}/retry`,
      );
      return data;
    },

    async settings(): Promise<PlatformSettingsRecord> {
      const { data } = await transport.request<PlatformSettingsRecord>("GET", "/admin/settings");
      return data;
    },

    async updateSettings(patch: SettingsUpdateInput): Promise<PlatformSettingsRecord> {
      const { data } = await transport.request<PlatformSettingsRecord>("PATCH", "/admin/settings", {
        body: patch,
      });
      return data;
    },

    async publishAnnouncement(body: AnnouncementInput): Promise<PublishAnnouncementResult> {
      const { data } = await transport.request<PublishAnnouncementResult>(
        "POST",
        "/admin/announcements",
        { body },
      );
      return data;
    },
  };
}

// ---------------------------------------------------------------------------
// Plugins
// ---------------------------------------------------------------------------

/**
 * Escape hatch for plugin-registered endpoints: the request is forwarded
 * verbatim to `/api/v1/plugins/{pluginId}{path}` and the envelope's `data`
 * payload is returned.
 */
export interface PluginsNamespace {
  /**
   * Calls a plugin endpoint.
   *
   * @param pluginId - Registered plugin id (e.g. `opentrove-featured-boosts`).
   * @param method - HTTP method for the plugin endpoint.
   * @param path - Plugin-relative path; a leading `/` is added when missing
   *   (e.g. `/packages`). Passed through verbatim after that.
   * @param body - Optional JSON body (ignored for `GET`).
   * @returns The envelope `data` payload typed by the caller.
   */
  call<TData = unknown>(
    pluginId: string,
    method: PluginHttpMethod,
    path: string,
    body?: unknown,
  ): Promise<TData>;
}

export function createPluginsNamespace(transport: Transport): PluginsNamespace {
  return {
    async call<TData = unknown>(
      pluginId: string,
      method: PluginHttpMethod,
      path: string,
      body?: unknown,
    ): Promise<TData> {
      const pluginPath = path.startsWith("/") ? path : `/${path}`;
      const options: RequestOptions | undefined =
        body !== undefined && method !== "GET" ? { body } : undefined;
      const { data } = await transport.request<TData>(
        method,
        `/plugins/${segment(pluginId)}${pluginPath}`,
        options,
      );
      return data;
    },
  };
}
