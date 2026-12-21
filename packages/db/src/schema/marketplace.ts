/**
 * Marketplace schema: dynamic categories, locations, listings with
 * full-text search (`tsvector` generated column + GIN) and fuzzy
 * `pg_trgm` similarity, images, and favorites.
 */

import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * Declarative attribute definition stored per category as JSONB. The
 * `@opentrove/core` validator compiles these into strict Zod v4 schemas.
 */
export interface CategoryAttributeDef {
  /** Machine key stored under `listings.attributes` (e.g. `battery_health`). */
  key: string;
  /** Human label shown on the post/edit form. */
  label: string;
  /** Attribute kind; drives both validation and JSONB filtering. */
  type: "text" | "number" | "select" | "boolean";
  /** Required attributes must be present when submitting a listing. */
  required?: boolean;
  /** Filterable attributes are exposed on search facets. */
  filterable?: boolean;
  /** Allowed values for `select` attributes. */
  options?: string[];
  /** Inclusive numeric bounds for `number` attributes. */
  min?: number;
  max?: number;
  /** Short helper copy rendered under the form control. */
  helpText?: string;
}

/** Postgres `tsvector` column type for Drizzle. */
const tsVector = customType<{ data: string; driverData: string }>({
  dataType() {
    return "tsvector";
  },
});

/** Listing condition vocabulary. */
export const listingConditionEnum = pgEnum("listing_condition", [
  "brand_new",
  "like_new",
  "good",
  "fair",
  "for_parts",
  "not_applicable",
] as const);

/** Moderation pipeline states. */
export const listingStatusEnum = pgEnum("listing_status", [
  "draft",
  "pending",
  "approved",
  "flagged",
  "paused",
  "sold",
  "rejected",
  "expired",
] as const);

/** Featured boost tiers. */
export const featuredTierEnum = pgEnum("featured_tier", [
  "standard",
  "featured",
  "spotlight",
] as const);

/** Dynamic category tree with per-category attribute schemas and fees. */
export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description"),
  /** Lucide icon name rendered in the UI. */
  icon: varchar("icon", { length: 60 }).notNull().default("tag"),
  parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, {
    onDelete: "set null",
  }),
  postFeeCents: integer("post_fee_cents").notNull().default(0),
  featuredFeeCents: integer("featured_fee_cents").notNull().default(900),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  attributeSchema: jsonb("attribute_schema").$type<CategoryAttributeDef[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Curated marketplace locations (city-level granularity). */
export const locations = pgTable("locations", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  region: varchar("region", { length: 80 }),
  countryCode: varchar("country_code", { length: 2 }),
  isActive: boolean("is_active").notNull().default(true),
});

/** Marketplace listings with trust metadata and hybrid-search columns. */
export const listings = pgTable(
  "listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human-facing reference, e.g. `AD-4821`. */
    publicId: varchar("public_id", { length: 20 }).notNull().unique(),
    slug: varchar("slug", { length: 180 }).notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    locationId: uuid("location_id").references(() => locations.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull(),
    /** `null` renders as "Contact for Price". */
    priceCents: integer("price_cents"),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    priceSuffix: varchar("price_suffix", { length: 10 }).notNull().default(""),
    isNegotiable: boolean("is_negotiable").notNull().default(true),
    condition: listingConditionEnum("condition").notNull().default("not_applicable"),
    status: listingStatusEnum("status").notNull().default("draft"),
    featured: boolean("featured").notNull().default(false),
    featuredTier: featuredTierEnum("featured_tier").notNull().default("standard"),
    featuredUntil: timestamp("featured_until"),
    /** Trust engine output (0 = guaranteed scam, 100 = pristine). */
    riskScore: integer("risk_score").notNull().default(95),
    riskReasons: jsonb("risk_reasons").$type<string[]>().notNull().default([]),
    similarityFlag: boolean("similarity_flag").notNull().default(false),
    /**
     * When the listing last changed moderation/status state — the SLA
     * aging clock for the ops queue (set on every transition, seed and
     * expiry included). `defaultNow()` covers the initial insert.
     */
    statusChangedAt: timestamp("status_changed_at").notNull().defaultNow(),
    /** Moderator currently working this listing (`null` = unassigned). */
    assignedToUserId: text("assigned_to_user_id").references((): AnyPgColumn => user.id, {
      onDelete: "set null",
    }),
    /** Dynamic category attributes validated by `buildCategoryAttributeSchema`. */
    attributes: jsonb("attributes").$type<Record<string, unknown>>().notNull().default({}),
    viewsCount: integer("views_count").notNull().default(0),
    savesCount: integer("saves_count").notNull().default(0),
    rejectionReason: text("rejection_reason"),
    expiresAt: timestamp("expires_at"),
    publishedAt: timestamp("published_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    /** English full-text search vector, always in sync with title + description. */
    searchVector: tsVector("search_vector")
      .notNull()
      .generatedAlwaysAs(
        sql`to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))`,
      ),
  },
  (t) => [
    index("idx_listings_search_vec").using("gin", t.searchVector),
    index("idx_listings_title_trgm").using("gin", sql`${t.title} gin_trgm_ops`),
    index("idx_listings_feed").on(t.status, t.featured, t.createdAt),
    index("idx_listings_cat_price").on(t.status, t.categoryId, t.priceCents),
    index("idx_listings_user_status").on(t.userId, t.status),
    /** SLA aging: queue position and per-moderator workload scans. */
    index("idx_listings_status_changed").on(t.status, t.statusChangedAt),
    index("idx_listings_assignee_status").on(t.assignedToUserId, t.status),
  ],
);

/** Ordered gallery images per listing. */
export const listingImages = pgTable(
  "listing_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    storageKey: text("storage_key").notNull(),
    position: integer("position").notNull().default(0),
    altText: varchar("alt_text", { length: 160 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_listing_images_listing").on(t.listingId, t.position)],
);

/** Saved listings (buyers). Composite PK prevents duplicates. */
export const favorites = pgTable(
  "favorites",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("pk_favorites_user_listing").on(t.userId, t.listingId),
    index("idx_favorites_listing").on(t.listingId),
  ],
);

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Location = typeof locations.$inferSelect;
export type NewLocation = typeof locations.$inferInsert;
export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;
export type ListingImage = typeof listingImages.$inferSelect;
export type NewListingImage = typeof listingImages.$inferInsert;
export type Favorite = typeof favorites.$inferSelect;
export type NewFavorite = typeof favorites.$inferInsert;
export type ListingCondition = (typeof listingConditionEnum.enumValues)[number];
export type ListingStatus = (typeof listingStatusEnum.enumValues)[number];
export type FeaturedTier = (typeof featuredTierEnum.enumValues)[number];
