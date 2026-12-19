/**
 * Authentication & identity schema.
 *
 * Better Auth v1 core tables (`user`, `session`, `account`, `verification`)
 * plus the API key table used by the Better Auth `apiKey()` plugin, so
 * Phase 3 cookie/bearer/API-key auth works out of the box. OpenTrove
 * marketplace extensions (handle, KYC, trust, moderation) live on `user`.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

/** Seller verification states used by the trust engine. */
export const kycStatusEnum = pgEnum("kyc_status", ["unverified", "pending", "verified"] as const);

/**
 * Better Auth `user` model with OpenTrove marketplace extensions.
 * Column names stay snake_case; Better Auth maps them via the Drizzle adapter.
 */
export const user = pgTable("user", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  // --- OpenTrove extensions ---
  handle: varchar("handle", { length: 40 }).notNull().unique(),
  phone: varchar("phone", { length: 32 }),
  /** Better Auth `phoneNumber()` plugin sign-in number (OTP flows, Phase 4). */
  phoneNumber: varchar("phone_number", { length: 32 }),
  phoneNumberVerified: boolean("phone_number_verified").notNull().default(false),
  locationCity: varchar("location_city", { length: 80 }),
  bio: text("bio"),
  kycStatus: kycStatusEnum("kyc_status").notNull().default("unverified"),
  trustScore: integer("trust_score").notNull().default(80),
  rating: numeric("rating", { precision: 3, scale: 2 }).notNull().default("5.00"),
  reviewsCount: integer("reviews_count").notNull().default(0),
  avatarBg: varchar("avatar_bg", { length: 40 }).notNull().default("bg-[#010094]"),
  role: varchar("role", { length: 20 }).notNull().default("user"),
  banned: boolean("banned").notNull().default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
});

/** Better Auth `session` model (with admin impersonation support). */
export const session = pgTable("session", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()`),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  impersonatedBy: text("impersonated_by"),
});

/** Better Auth `account` model (credentials + OAuth links). */
export const account = pgTable("account", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()`),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Better Auth `verification` model (email codes, reset tokens). */
export const verification = pgTable("verification", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()`),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Better Auth `apiKey()` plugin model — serves both users and admins.
 *
 * Matches `@better-auth/api-key` 1.7: keys reference their owner through
 * `referenceId` (the user id under the default `references: "user"` config)
 * and carry a `configId` for multi-configuration setups. */
export const apikey = pgTable(
  "apikey",
  {
    id: text("id").primaryKey().default(sql`gen_random_uuid()`),
    /** Plugin configuration this key belongs to (default: `"default"`). */
    configId: text("config_id").notNull().default("default"),
    name: text("name"),
    start: text("start"),
    prefix: text("prefix"),
    key: text("key").notNull(),
    /** Owner id (`userId` under the default `references: \"user\"` config). */
    referenceId: text("reference_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    refillInterval: integer("refill_interval"),
    refillAmount: integer("refill_amount"),
    lastRefillAt: timestamp("last_refill_at"),
    enabled: boolean("enabled").notNull().default(true),
    rateLimitEnabled: boolean("rate_limit_enabled").notNull().default(true),
    rateLimitTimeWindow: integer("rate_limit_time_window"),
    rateLimitMax: integer("rate_limit_max"),
    requestCount: integer("request_count").notNull().default(0),
    remaining: integer("remaining"),
    lastRequest: timestamp("last_request"),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    permissions: jsonb("permissions"),
    metadata: jsonb("metadata"),
  },
  (t) => [
    index("idx_apikey_config").on(t.configId),
    index("idx_apikey_reference").on(t.referenceId),
  ],
);

/**
 * Per-user storefront preferences (Phase 3). One row per user, created
 * lazily on first read/write; every column carries a safe default so
 * `GET /api/v1/me/preferences` always returns a full object.
 */
export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** ISO-4217-style code from the supported currency set (USD | ETB | EUR | GBP). */
  preferredCurrency: varchar("preferred_currency", { length: 3 }).notNull().default("USD"),
  /** Free-form default location label (e.g. "Addis Ababa, ET"). */
  defaultLocation: varchar("default_location", { length: 100 }),
  /** Marketplace search radius around the default location. */
  searchRadiusKm: integer("search_radius_km").notNull().default(25),
  /** Compact card density for listing grids. */
  compactCards: boolean("compact_cards").notNull().default(false),
  /** Theme preference: "system" | "light" | "dark". */
  theme: varchar("theme", { length: 10 }).notNull().default("system"),
  /** Hide phone number on listings/messages by default. */
  maskPhone: boolean("mask_phone").notNull().default(true),
  /** Opt into escrow-style flows when available (beta). */
  escrowDefault: boolean("escrow_default").notNull().default(true),
  /** Price-drop alerts for saved searches and favorites. */
  priceAlerts: boolean("price_alerts").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type User = typeof user.$inferSelect;
export type NewUser = typeof user.$inferInsert;
export type Session = typeof session.$inferSelect;
export type NewSession = typeof session.$inferInsert;
export type Account = typeof account.$inferSelect;
export type NewAccount = typeof account.$inferInsert;
export type Verification = typeof verification.$inferSelect;
export type NewVerification = typeof verification.$inferInsert;
export type ApiKey = typeof apikey.$inferSelect;
export type NewApiKey = typeof apikey.$inferInsert;
export type UserPreferences = typeof userPreferences.$inferSelect;
export type NewUserPreferences = typeof userPreferences.$inferInsert;
