/**
 * Operations schema: moderation reports, billing ledger, webhooks, audit
 * logs, storefront announcements, platform governance settings, and the
 * rate-limit buckets used by the API layer.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { listings } from "./marketplace";

/** Report severity triage. */
export const reportSeverityEnum = pgEnum("report_severity", ["low", "medium", "high"] as const);

/** Report lifecycle. */
export const reportStatusEnum = pgEnum("report_status", ["open", "resolved", "dismissed"] as const);

/** Billing ledger states. */
export const transactionStatusEnum = pgEnum("transaction_status", [
  "pending",
  "paid",
  "refunded",
  "failed",
] as const);

/** Audit log streams (who watches which tail). */
export const auditStreamEnum = pgEnum("audit_stream", [
  "moderation",
  "billing",
  "trust",
  "system",
  "mcp",
] as const);

/** Moderation policy modes. */
export const moderationModeEnum = pgEnum("moderation_mode", [
  "auto_approve",
  "risk_gated",
  "manual_review",
] as const);

/** Community reports against listings. */
export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human-facing reference, e.g. `RPT-902`. */
    publicId: varchar("public_id", { length: 20 }).notNull().unique(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 120 }).notNull(),
    details: text("details"),
    severity: reportSeverityEnum("severity").notNull().default("medium"),
    status: reportStatusEnum("status").notNull().default("open"),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [
    index("idx_reports_status_created").on(t.status, t.createdAt),
    index("idx_reports_listing").on(t.listingId),
  ],
);

/** Billing ledger for featured boosts and (future) escrow flows. */
export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human-facing reference, e.g. `TX-7801`. */
    publicId: varchar("public_id", { length: 20 }).notNull().unique(),
    listingId: uuid("listing_id").references(() => listings.id, { onDelete: "set null" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tier: varchar("tier", { length: 60 }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    status: transactionStatusEnum("status").notNull().default("paid"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("idx_transactions_user_created").on(t.userId, t.createdAt),
    index("idx_transactions_listing").on(t.listingId),
  ],
);

/** Outgoing webhook subscriptions (HMAC-SHA256 signed). */
export const webhooks = pgTable("webhooks", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Human-facing reference, e.g. `WH-101`. */
  publicId: varchar("public_id", { length: 20 }).notNull().unique(),
  url: text("url").notNull(),
  secret: varchar("secret", { length: 128 }).notNull(),
  events: jsonb("events").$type<string[]>().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  deliveriesCount: integer("deliveries_count").notNull().default(0),
  lastDeliveredAt: timestamp("last_delivered_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * Append-only delivery ledger for every outgoing webhook dispatch (live
 * events and pings). Payloads/responses are truncated server-side to keep
 * rows bounded; retention is 30 days (webhook-deliveries-cleanup cron).
 */
export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    webhookId: uuid("webhook_id")
      .notNull()
      .references(() => webhooks.id, { onDelete: "cascade" }),
    /** Event name (`listing.created`, `ping`, …). */
    event: varchar("event", { length: 60 }).notNull(),
    /** 1 = first dispatch; retries increment (`attempt = original + 1`). */
    attempt: integer("attempt").notNull().default(1),
    ok: boolean("ok").notNull(),
    /** HTTP status of the subscriber response (null on timeout/network). */
    statusCode: integer("status_code"),
    latencyMs: integer("latency_ms"),
    /** Signed request body, safely truncated to <= 4 KB. */
    requestPayload: jsonb("request_payload").$type<Record<string, unknown>>(),
    /** Subscriber response body, safely truncated to <= 2 KB. */
    responseBody: text("response_body"),
    /** Timeout / network error text (null on success). */
    errorText: text("error_text"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_webhook_deliveries_hook_created").on(t.webhookId, t.createdAt)],
);

export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type NewWebhookDelivery = typeof webhookDeliveries.$inferInsert;

/** Append-only audit trail across moderation, billing, trust, and MCP. */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    publicId: varchar("public_id", { length: 20 }).notNull().unique(),
    stream: auditStreamEnum("stream").notNull(),
    actorId: text("actor_id"),
    actorLabel: varchar("actor_label", { length: 80 }).notNull(),
    action: varchar("action", { length: 80 }).notNull(),
    summary: text("summary").notNull(),
    targetType: varchar("target_type", { length: 40 }).notNull(),
    targetId: varchar("target_id", { length: 80 }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_audit_logs_stream_created").on(t.stream, t.createdAt)],
);

/** The single live storefront notice-bar announcement. */
export const announcements = pgTable("announcements", {
  id: uuid("id").primaryKey().defaultRandom(),
  text: text("text").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  variant: varchar("variant", { length: 30 }).notNull().default("nebula"),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Governance singleton (`id = 'singleton'`). */
export const platformSettings = pgTable("platform_settings", {
  id: varchar("id", { length: 20 }).primaryKey().default("singleton"),
  siteName: varchar("site_name", { length: 80 }).notNull().default("OpenTrove"),
  autoApproveVerified: boolean("auto_approve_verified").notNull().default(true),
  priceAnomalyGuard: boolean("price_anomaly_guard").notNull().default(true),
  escrowBeta: boolean("escrow_beta").notNull().default(true),
  requirePhoneVerify: boolean("require_phone_verify").notNull().default(true),
  moderationMode: moderationModeEnum("moderation_mode").notNull().default("risk_gated"),
  maxImagesPerListing: integer("max_images_per_listing").notNull().default(6),
  listingExpiryDays: integer("listing_expiry_days").notNull().default(30),
  defaultCurrency: varchar("default_currency", { length: 3 }).notNull().default("USD"),
  supportedCurrencies: jsonb("supported_currencies")
    .$type<string[]>()
    .notNull()
    .default(["USD", "ETB", "EUR", "GBP"]),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Fixed-window rate limiter buckets keyed by route + identity. */
export const rateLimitBuckets = pgTable("rate_limit_buckets", {
  key: varchar("key", { length: 180 }).primaryKey(),
  count: integer("count").notNull().default(0),
  windowExpiresAt: timestamp("window_expires_at").notNull(),
});

export type Report = typeof reports.$inferSelect;
export type NewReport = typeof reports.$inferInsert;
export type ReportSeverity = (typeof reportSeverityEnum.enumValues)[number];
export type ReportStatus = (typeof reportStatusEnum.enumValues)[number];
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type TransactionStatus = (typeof transactionStatusEnum.enumValues)[number];
export type Webhook = typeof webhooks.$inferSelect;
export type NewWebhook = typeof webhooks.$inferInsert;
export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
export type Announcement = typeof announcements.$inferSelect;
export type NewAnnouncement = typeof announcements.$inferInsert;
export type PlatformSettings = typeof platformSettings.$inferSelect;
export type NewPlatformSettings = typeof platformSettings.$inferInsert;
export type RateLimitBucket = typeof rateLimitBuckets.$inferSelect;
export type NewRateLimitBucket = typeof rateLimitBuckets.$inferInsert;
export type AuditStream = (typeof auditStreamEnum.enumValues)[number];
export type ModerationMode = (typeof moderationModeEnum.enumValues)[number];
