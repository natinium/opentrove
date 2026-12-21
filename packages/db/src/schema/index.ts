/**
 * Assembled Drizzle schema and relations for `@opentrove/db`.
 */
import { relations } from "drizzle-orm";
import {
  type Account,
  type ApiKey,
  account,
  apikey,
  type Session,
  session,
  type User,
  type UserPreferences,
  user,
  userPreferences,
  type Verification,
  verification,
} from "./auth";
import {
  type Category,
  categories,
  type Favorite,
  favorites,
  type Listing,
  type ListingImage,
  type Location,
  listingImages,
  listings,
  locations,
} from "./marketplace";
import { type Conversation, conversations, type Message, messages } from "./messaging";
import {
  type Announcement,
  type AuditLog,
  announcements,
  auditLogs,
  type PlatformSettings,
  platformSettings,
  type RateLimitBucket,
  type Report,
  rateLimitBuckets,
  reports,
  type Transaction,
  transactions,
  type Webhook,
  type WebhookDelivery,
  webhookDeliveries,
  webhooks,
} from "./ops";

export * from "./auth";
export * from "./marketplace";
export * from "./messaging";
export * from "./ops";

/** Users own listings, favorites, conversations, messages, and reports. */
export const usersRelations = relations(user, ({ many, one }) => ({
  listings: many(listings),
  favorites: many(favorites),
  conversationsAsBuyer: many(conversations, { relationName: "buyer" }),
  conversationsAsSeller: many(conversations, { relationName: "seller" }),
  messages: many(messages),
  reportsFiled: many(reports, { relationName: "reporter" }),
  accounts: many(account),
  sessions: many(session),
  apiKeys: many(apikey),
  preferences: one(userPreferences),
}));

/** Sessions and accounts belong to a user. */
export const sessionsRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const accountsRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const apiKeysRelations = relations(apikey, ({ one }) => ({
  user: one(user, { fields: [apikey.referenceId], references: [user.id] }),
}));

/** One-to-one per-user storefront preferences (Phase 3). */
export const userPreferencesRelations = relations(userPreferences, ({ one }) => ({
  user: one(user, { fields: [userPreferences.userId], references: [user.id] }),
}));

/** Categories form a self-referencing tree and own listings. */
export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: "category-parent",
  }),
  children: many(categories, { relationName: "category-parent" }),
  listings: many(listings),
}));

export const locationsRelations = relations(locations, ({ many }) => ({
  listings: many(listings),
}));

export const listingsRelations = relations(listings, ({ one, many }) => ({
  seller: one(user, { fields: [listings.userId], references: [user.id] }),
  category: one(categories, {
    fields: [listings.categoryId],
    references: [categories.id],
  }),
  location: one(locations, {
    fields: [listings.locationId],
    references: [locations.id],
  }),
  images: many(listingImages),
  favorites: many(favorites),
  conversations: many(conversations),
  reports: many(reports),
  transactions: many(transactions),
}));

export const listingImagesRelations = relations(listingImages, ({ one }) => ({
  listing: one(listings, {
    fields: [listingImages.listingId],
    references: [listings.id],
  }),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(user, { fields: [favorites.userId], references: [user.id] }),
  listing: one(listings, { fields: [favorites.listingId], references: [listings.id] }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  listing: one(listings, {
    fields: [conversations.listingId],
    references: [listings.id],
  }),
  buyer: one(user, {
    fields: [conversations.buyerId],
    references: [user.id],
    relationName: "buyer",
  }),
  seller: one(user, {
    fields: [conversations.sellerId],
    references: [user.id],
    relationName: "seller",
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  sender: one(user, { fields: [messages.senderId], references: [user.id] }),
}));

export const reportsRelations = relations(reports, ({ one }) => ({
  listing: one(listings, { fields: [reports.listingId], references: [listings.id] }),
  reporter: one(user, {
    fields: [reports.reporterId],
    references: [user.id],
    relationName: "reporter",
  }),
  resolver: one(user, {
    fields: [reports.resolvedBy],
    references: [user.id],
    relationName: "resolver",
  }),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  listing: one(listings, {
    fields: [transactions.listingId],
    references: [listings.id],
  }),
  user: one(user, { fields: [transactions.userId], references: [user.id] }),
}));

export const webhooksRelations = relations(webhooks, ({ many }) => ({
  deliveries: many(webhookDeliveries),
}));

export const webhookDeliveriesRelations = relations(webhookDeliveries, ({ one }) => ({
  webhook: one(webhooks, {
    fields: [webhookDeliveries.webhookId],
    references: [webhooks.id],
  }),
}));

/**
 * The complete schema object handed to `drizzle(pool, { schema })` so the
 * relational query API (`db.query.*`) works everywhere.
 */
export const schema = {
  user,
  session,
  account,
  verification,
  apikey,
  userPreferences,
  categories,
  locations,
  listings,
  listingImages,
  favorites,
  conversations,
  messages,
  reports,
  transactions,
  webhooks,
  webhookDeliveries,
  auditLogs,
  announcements,
  platformSettings,
  rateLimitBuckets,
  usersRelations,
  sessionsRelations,
  accountsRelations,
  apiKeysRelations,
  userPreferencesRelations,
  categoriesRelations,
  locationsRelations,
  listingsRelations,
  listingImagesRelations,
  favoritesRelations,
  conversationsRelations,
  messagesRelations,
  reportsRelations,
  transactionsRelations,
  webhooksRelations,
  webhookDeliveriesRelations,
} as const;

export type OpenTroveSchema = typeof schema;

export type {
  Account,
  Announcement,
  ApiKey,
  AuditLog,
  Category,
  Conversation,
  Favorite,
  Listing,
  ListingImage,
  Location,
  Message,
  PlatformSettings,
  RateLimitBucket,
  Report,
  Session,
  Transaction,
  User,
  UserPreferences,
  Verification,
  Webhook,
  WebhookDelivery,
};
