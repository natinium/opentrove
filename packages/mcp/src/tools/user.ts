/**
 * User-role MCP tools: buyer/seller marketplace workflows.
 *
 * Every tool runs through the same domain services and query shapes as
 * REST API v1 (`@opentrove/core` services, identical favorites /
 * conversations semantics), so MCP agents and REST clients observe one
 * consistent marketplace.
 */
import { OpenTroveError, type SearchInput, type SearchSort } from "@opentrove/core";
import {
  categories,
  conversations,
  favorites,
  type Listing,
  listings,
  locations,
  messages,
  user,
} from "@opentrove/db";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { z } from "zod";

import { defineTool, type McpToolCallContext, type McpToolDefinition } from "../types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const listingConditionValues = [
  "brand_new",
  "like_new",
  "good",
  "fair",
  "for_parts",
  "not_applicable",
] as const;

export const searchSortValues = [
  "relevance",
  "featured",
  "newest",
  "price_asc",
  "price_desc",
  "popular",
] as const;

export const reportSeverityValues = ["low", "medium", "high"] as const;

/** Resolves a listing by uuid, `AD-xxxx` public id, or slug (REST parity). */
export async function resolveListing(db: McpToolCallContext["db"], ref: string): Promise<Listing> {
  const trimmed = ref.trim();
  if (!trimmed) throw OpenTroveError.validation("A listing reference is required");
  if (UUID_RE.test(trimmed)) {
    const [row] = await db.select().from(listings).where(eq(listings.id, trimmed)).limit(1);
    if (row) return row;
    throw OpenTroveError.notFound(`Listing ${ref} not found`);
  }
  const [row] = await db
    .select()
    .from(listings)
    .where(
      or(eq(listings.publicId, trimmed.toUpperCase()), eq(listings.slug, trimmed.toLowerCase())),
    )
    .limit(1);
  if (!row) throw OpenTroveError.notFound(`Listing ${ref} not found`);
  return row;
}

/** Seller + category + location + image summary for one listing row. */
async function listingDetail(
  db: McpToolCallContext["db"],
  listing: Listing,
): Promise<Record<string, unknown>> {
  const [seller] = await db
    .select({
      id: user.id,
      handle: user.handle,
      name: user.name,
      kycStatus: user.kycStatus,
      trustScore: user.trustScore,
      rating: user.rating,
    })
    .from(user)
    .where(eq(user.id, listing.userId))
    .limit(1);
  const [category] = await db
    .select({ slug: categories.slug, name: categories.name, icon: categories.icon })
    .from(categories)
    .where(eq(categories.id, listing.categoryId))
    .limit(1);
  const location = listing.locationId
    ? ((
        await db
          .select({ slug: locations.slug, name: locations.name })
          .from(locations)
          .where(eq(locations.id, listing.locationId))
          .limit(1)
      )[0] ?? null)
    : null;
  const images = await db.execute(sql`
    select url, alt_text as "altText", position
    from listing_images
    where listing_id = ${listing.id}
    order by position asc
  `);

  return {
    id: listing.id,
    publicId: listing.publicId,
    slug: listing.slug,
    title: listing.title,
    description: listing.description,
    priceCents: listing.priceCents,
    currency: listing.currency,
    priceSuffix: listing.priceSuffix,
    condition: listing.condition,
    status: listing.status,
    featured: listing.featured,
    featuredTier: listing.featuredTier,
    isNegotiable: listing.isNegotiable,
    riskScore: listing.riskScore,
    attributes: listing.attributes,
    rejectionReason: listing.rejectionReason,
    viewsCount: listing.viewsCount,
    savesCount: listing.savesCount,
    expiresAt: listing.expiresAt,
    createdAt: listing.createdAt,
    images: images.rows,
    seller: seller ?? null,
    category: category ?? null,
    location: location ?? null,
  };
}

const listingRefSchema = z
  .string()
  .min(1)
  .describe("Listing reference: uuid, `AD-4821`-style public id, or slug");

export function buildUserTools(): McpToolDefinition[] {
  const whoami = defineTool({
    name: "whoami",
    title: "Who am I",
    description:
      "Identify the actor behind the current MCP connection: profile, role, trust, KYC status, and the API key's granted scopes.",
    role: "both",
    scope: "",
    inputSchema: z.object({}),
    async handler(_input, ctx) {
      const counts = await ctx.db.execute(sql`
        select
          (select count(*) from listings where user_id = ${ctx.actor.userId}) as listings,
          (select count(*) from favorites where user_id = ${ctx.actor.userId}) as favorites,
          (select count(*) from conversations where buyer_id = ${ctx.actor.userId} or seller_id = ${ctx.actor.userId}) as conversations
      `);
      const row = counts.rows[0] ?? {};
      return {
        userId: ctx.actor.userId,
        handle: ctx.actor.handle,
        name: ctx.actor.name,
        email: ctx.actor.email,
        role: ctx.actor.role,
        kycStatus: ctx.actor.kycStatus,
        trustScore: ctx.actor.trustScore,
        banned: ctx.actor.banned,
        auth: {
          via: ctx.actor.via,
          apiKeyName: ctx.actor.apiKeyName ?? null,
          apiKeyPermissions: ctx.actor.apiKeyPermissions ?? null,
        },
        counts: {
          listings: Number(row.listings ?? 0),
          favorites: Number(row.favorites ?? 0),
          conversations: Number(row.conversations ?? 0),
        },
      };
    },
  });

  const searchListings = defineTool({
    name: "search_listings",
    title: "Search listings",
    description:
      "Hybrid full-text + trigram search across approved marketplace listings. Filter by category, location, price range, condition, verified sellers, or dynamic attributes.",
    role: "user",
    scope: "listings:search",
    inputSchema: z.object({
      q: z.string().max(120).optional().describe("Free-text query (typo tolerant)"),
      categorySlug: z.string().optional().describe("Category slug, e.g. `electronics`"),
      locationSlug: z.string().optional().describe("Location slug, e.g. `addis-ababa`"),
      condition: z.enum(listingConditionValues).optional(),
      minPriceCents: z.number().int().min(0).optional(),
      maxPriceCents: z.number().int().min(0).optional(),
      verifiedOnly: z.boolean().optional().describe("Only KYC-verified sellers"),
      sellerId: z.string().optional().describe("Restrict to one seller's public listings"),
      attributes: z
        .record(
          z.string(),
          z.object({
            eq: z.union([z.string(), z.number(), z.boolean()]).optional(),
            gte: z.number().optional(),
            lte: z.number().optional(),
          }),
        )
        .optional()
        .describe("Dynamic category attribute filters keyed by attribute key"),
      sort: z.enum(searchSortValues).optional(),
      limit: z.number().int().min(1).max(50).default(20),
      cursor: z.string().optional().describe("Opaque cursor from a previous page (`nextCursor`)"),
    }),
    async handler(input, ctx) {
      const searchInput: SearchInput = {
        ...(input.q !== undefined ? { q: input.q } : {}),
        ...(input.categorySlug !== undefined ? { categorySlug: input.categorySlug } : {}),
        ...(input.locationSlug !== undefined ? { locationSlug: input.locationSlug } : {}),
        ...(input.condition !== undefined ? { condition: input.condition } : {}),
        ...(input.minPriceCents !== undefined ? { minPriceCents: input.minPriceCents } : {}),
        ...(input.maxPriceCents !== undefined ? { maxPriceCents: input.maxPriceCents } : {}),
        ...(input.verifiedOnly !== undefined ? { verifiedOnly: input.verifiedOnly } : {}),
        ...(input.sellerId !== undefined ? { sellerId: input.sellerId } : {}),
        ...(input.attributes !== undefined ? { attributes: input.attributes } : {}),
        ...(input.sort !== undefined ? { sort: input.sort as SearchSort } : {}),
        ...(input.cursor !== undefined ? { cursor: input.cursor } : {}),
        limit: input.limit,
      };
      const result = await ctx.instance.services.search.run(searchInput);
      return {
        total: result.total,
        nextCursor: result.nextCursor,
        items: result.items.map((item) => ({
          publicId: item.publicId,
          slug: item.slug,
          title: item.title,
          priceCents: item.priceCents,
          currency: item.currency,
          priceSuffix: item.priceSuffix,
          condition: item.condition,
          status: item.status,
          featured: item.featured,
          isNegotiable: item.isNegotiable,
          riskScore: item.riskScore,
          viewsCount: item.viewsCount,
          savesCount: item.savesCount,
          imageUrl: item.imageUrl,
          attributes: item.attributes,
          seller: item.seller,
          category: item.category,
          location: item.location,
        })),
      };
    },
  });

  const getListing = defineTool({
    name: "get_listing",
    title: "Get listing",
    description:
      "Fetch one listing with photos, dynamic category attributes, seller summary, and location. Owners and staff also see non-public statuses and rejection reasons.",
    role: "user",
    scope: "listings:read",
    inputSchema: z.object({ listing: listingRefSchema }),
    async handler(input, ctx) {
      const listing = await resolveListing(ctx.db, input.listing);
      const isOwner = listing.userId === ctx.actor.userId;
      const isStaff = ctx.actor.role === "admin" || ctx.actor.role === "moderator";
      if (listing.status !== "approved" && !isOwner && !isStaff) {
        throw OpenTroveError.notFound(`Listing ${input.listing} not found`);
      }
      return listingDetail(ctx.db, listing);
    },
  });

  const getSellerTrust = defineTool({
    name: "get_seller_trust",
    title: "Get seller trust",
    description:
      "Inspect a seller's trust profile before negotiating: trust score, KYC badge, rating, review count, and live listing statistics.",
    role: "user",
    scope: "trust:read",
    inputSchema: z.object({
      sellerId: z.string().optional().describe("Seller user id"),
      sellerHandle: z.string().optional().describe("Seller @handle"),
    }),
    async handler(input, ctx) {
      if (!input.sellerId && !input.sellerHandle) {
        throw OpenTroveError.validation("Provide `sellerId` or `sellerHandle`");
      }
      const [seller] = await ctx.db
        .select({
          id: user.id,
          handle: user.handle,
          name: user.name,
          kycStatus: user.kycStatus,
          trustScore: user.trustScore,
          rating: user.rating,
          reviewsCount: user.reviewsCount,
          banned: user.banned,
          createdAt: user.createdAt,
        })
        .from(user)
        .where(
          input.sellerId
            ? eq(user.id, input.sellerId)
            : eq(user.handle, (input.sellerHandle ?? "").replace(/^@/, "")),
        )
        .limit(1);
      if (!seller) throw OpenTroveError.notFound("Seller not found");
      const stats = await ctx.db.execute(sql`
        select
          count(*) filter (where status = 'approved') as active_listings,
          count(*) filter (where status = 'sold') as sold_listings,
          count(*) filter (where status in ('pending', 'flagged')) as in_review
        from listings where user_id = ${seller.id}
      `);
      const row = stats.rows[0] ?? {};
      return {
        ...seller,
        stats: {
          activeListings: Number(row.active_listings ?? 0),
          soldListings: Number(row.sold_listings ?? 0),
          inReview: Number(row.in_review ?? 0),
        },
      };
    },
  });

  const createListing = defineTool({
    name: "create_listing",
    title: "Create listing",
    description:
      "Publish a new ad through the full platform pipeline: category attribute validation, trust-engine risk scoring, moderation routing, and webhook dispatch. Returns the moderation verdict.",
    role: "user",
    scope: "listings:create",
    inputSchema: z.object({
      title: z.string().min(4).max(160),
      description: z.string().min(10).max(5000),
      categorySlug: z.string().describe("Category slug the ad belongs to"),
      priceCents: z
        .number()
        .int()
        .min(0)
        .nullable()
        .describe("Price in minor units (cents); `null` renders as Contact for Price"),
      currency: z.string().length(3).default("USD"),
      condition: z.enum(listingConditionValues).default("not_applicable"),
      locationSlug: z.string().optional(),
      isNegotiable: z.boolean().default(true),
      priceSuffix: z.string().max(10).default(""),
      attributes: z
        .record(z.string(), z.unknown())
        .optional()
        .describe("Dynamic category attributes validated against the category schema"),
      images: z
        .array(z.object({ url: z.string().url(), altText: z.string().max(160).optional() }))
        .max(12)
        .optional(),
    }),
    async handler(input, ctx) {
      const category = await ctx.instance.services.categories.bySlug(input.categorySlug);
      if (!category) throw OpenTroveError.validation(`Unknown category: ${input.categorySlug}`);
      let locationId: string | null = null;
      if (input.locationSlug !== undefined) {
        const [location] = await ctx.db
          .select({ id: locations.id })
          .from(locations)
          .where(eq(locations.slug, input.locationSlug))
          .limit(1);
        if (!location) throw OpenTroveError.validation(`Unknown location: ${input.locationSlug}`);
        locationId = location.id;
      }
      const result = await ctx.instance.services.listings.create(
        {
          title: input.title,
          description: input.description,
          priceCents: input.priceCents,
          categoryId: category.id,
          locationId,
          condition: input.condition,
          currency: input.currency,
          priceSuffix: input.priceSuffix,
          isNegotiable: input.isNegotiable,
          ...(input.attributes !== undefined ? { attributes: input.attributes } : {}),
          ...(input.images !== undefined
            ? { images: input.images.map((image, index) => ({ ...image, position: index })) }
            : {}),
        },
        { sellerId: ctx.actor.userId },
      );
      return {
        listing: {
          id: result.listing.id,
          publicId: result.listing.publicId,
          slug: result.listing.slug,
          title: result.listing.title,
          status: result.listing.status,
          riskScore: result.listing.riskScore,
          riskReasons: result.listing.riskReasons,
          featured: result.listing.featured,
        },
        hooksRun: result.hooksRun,
      };
    },
  });

  const reportListing = defineTool({
    name: "report_listing",
    title: "Report listing",
    description:
      "File a community abuse report against a listing (scam, counterfeit, wrong category, ...). The moderation team reviews it in the ops queue.",
    role: "user",
    scope: "",
    inputSchema: z.object({
      listing: listingRefSchema,
      reason: z.string().min(4).max(120),
      details: z.string().max(2000).optional(),
      severity: z.enum(reportSeverityValues).default("medium"),
    }),
    async handler(input, ctx) {
      const listing = await resolveListing(ctx.db, input.listing);
      const report = await ctx.instance.services.moderation.submitReport({
        listingId: listing.id,
        reporterId: ctx.actor.userId,
        reason: input.reason,
        ...(input.details !== undefined ? { details: input.details } : {}),
        severity: input.severity,
      });
      return {
        report: {
          id: report.id,
          publicId: report.publicId,
          status: report.status,
          severity: report.severity,
        },
      };
    },
  });

  const listSavedItems = defineTool({
    name: "list_saved_items",
    title: "List saved items",
    description: "The actor's saved (watchlist) listings with live prices and seller trust.",
    role: "user",
    scope: "saved-items:manage",
    inputSchema: z.object({}),
    async handler(_input, ctx) {
      const rows = await ctx.db
        .select({
          savedAt: favorites.createdAt,
          publicId: listings.publicId,
          slug: listings.slug,
          title: listings.title,
          priceCents: listings.priceCents,
          currency: listings.currency,
          status: listings.status,
          sellerHandle: user.handle,
          sellerTrust: user.trustScore,
          categorySlug: categories.slug,
        })
        .from(favorites)
        .innerJoin(listings, eq(favorites.listingId, listings.id))
        .innerJoin(user, eq(listings.userId, user.id))
        .innerJoin(categories, eq(listings.categoryId, categories.id))
        .where(eq(favorites.userId, ctx.actor.userId))
        .orderBy(desc(favorites.createdAt))
        .limit(100);
      return { items: rows, total: rows.length };
    },
  });

  const saveListing = defineTool({
    name: "save_listing",
    title: "Save listing",
    description: "Bookmark a listing to the actor's watchlist (idempotent).",
    role: "user",
    scope: "saved-items:manage",
    inputSchema: z.object({ listing: listingRefSchema }),
    async handler(input, ctx) {
      const listing = await resolveListing(ctx.db, input.listing);
      const [saved] = await ctx.db
        .insert(favorites)
        .values({ userId: ctx.actor.userId, listingId: listing.id })
        .onConflictDoNothing()
        .returning();
      if (saved) {
        await ctx.db
          .update(listings)
          .set({ savesCount: (listing.savesCount ?? 0) + 1 })
          .where(eq(listings.id, listing.id));
      }
      return { saved: saved !== undefined, listingId: listing.id, publicId: listing.publicId };
    },
  });

  const unsaveListing = defineTool({
    name: "unsave_listing",
    title: "Unsave listing",
    description: "Remove a listing from the actor's watchlist.",
    role: "user",
    scope: "saved-items:manage",
    inputSchema: z.object({ listing: listingRefSchema }),
    async handler(input, ctx) {
      const listing = await resolveListing(ctx.db, input.listing);
      const removed = await ctx.db
        .delete(favorites)
        .where(and(eq(favorites.userId, ctx.actor.userId), eq(favorites.listingId, listing.id)))
        .returning();
      if (removed.length > 0 && (listing.savesCount ?? 0) > 0) {
        await ctx.db
          .update(listings)
          .set({ savesCount: listing.savesCount - 1 })
          .where(eq(listings.id, listing.id));
      }
      return { removed: removed.length > 0, listingId: listing.id, publicId: listing.publicId };
    },
  });

  const listConversations = defineTool({
    name: "list_conversations",
    title: "List conversations",
    description:
      "The actor's buyer/seller conversations with listing context and last-activity order.",
    role: "user",
    scope: "chat:read",
    inputSchema: z.object({}),
    async handler(_input, ctx) {
      const rows = await ctx.db
        .select({
          id: conversations.id,
          listingId: conversations.listingId,
          listingPublicId: listings.publicId,
          listingTitle: listings.title,
          buyerId: conversations.buyerId,
          sellerId: conversations.sellerId,
          lastMessageAt: conversations.lastMessageAt,
          createdAt: conversations.createdAt,
        })
        .from(conversations)
        .innerJoin(listings, eq(conversations.listingId, listings.id))
        .where(
          or(
            eq(conversations.buyerId, ctx.actor.userId),
            eq(conversations.sellerId, ctx.actor.userId),
          ),
        )
        .orderBy(desc(conversations.lastMessageAt))
        .limit(50);
      return { conversations: rows, total: rows.length };
    },
  });

  const requireConversation = async (ctx: McpToolCallContext, conversationId: string) => {
    const [conversation] = await ctx.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    if (!conversation) throw OpenTroveError.notFound("Conversation not found");
    if (conversation.buyerId !== ctx.actor.userId && conversation.sellerId !== ctx.actor.userId) {
      throw OpenTroveError.forbidden("You are not a participant in this conversation");
    }
    return conversation;
  };

  const getConversation = defineTool({
    name: "get_conversation",
    title: "Get conversation",
    description:
      "Read the full ascending message history of one conversation the actor participates in.",
    role: "user",
    scope: "chat:read",
    inputSchema: z.object({
      conversationId: z.string().min(1),
      limit: z.number().int().min(1).max(100).default(50),
    }),
    async handler(input, ctx) {
      const conversation = await requireConversation(ctx, input.conversationId);
      const rows = await ctx.db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversation.id))
        .orderBy(messages.createdAt)
        .limit(input.limit);
      return { conversation, messages: rows };
    },
  });

  const sendMessage = defineTool({
    name: "send_message",
    title: "Send message",
    description:
      "Negotiate: send a chat message either into an existing conversation (`conversationId`) or opening one on a listing (`listing`). Buyers cannot message their own listings.",
    role: "user",
    scope: "chat:send",
    inputSchema: z.object({
      conversationId: z.string().optional().describe("Existing conversation to append to"),
      listing: listingRefSchema
        .optional()
        .describe("Start (or resume) a conversation on this listing"),
      body: z.string().trim().min(1).max(2000),
    }),
    async handler(input, ctx) {
      if (!input.conversationId && !input.listing) {
        throw OpenTroveError.validation("Provide `conversationId` or `listing`");
      }
      let conversationId: string;
      if (input.conversationId) {
        const conversation = await requireConversation(ctx, input.conversationId);
        conversationId = conversation.id;
      } else {
        const listing = await resolveListing(ctx.db, input.listing ?? "");
        if (listing.userId === ctx.actor.userId) {
          throw OpenTroveError.validation("You cannot start a conversation on your own listing");
        }
        const [conversation] = await ctx.db
          .insert(conversations)
          .values({ listingId: listing.id, buyerId: ctx.actor.userId, sellerId: listing.userId })
          .onConflictDoUpdate({
            target: [conversations.listingId, conversations.buyerId],
            set: { lastMessageAt: new Date() },
          })
          .returning();
        if (!conversation) throw new Error("Failed to upsert conversation");
        conversationId = conversation.id;
      }
      const [message] = await ctx.db
        .insert(messages)
        .values({ conversationId, senderId: ctx.actor.userId, body: input.body })
        .returning();
      await ctx.db
        .update(conversations)
        .set({ lastMessageAt: new Date() })
        .where(eq(conversations.id, conversationId));
      return { conversationId, message };
    },
  });

  return [
    whoami,
    searchListings,
    getListing,
    getSellerTrust,
    createListing,
    reportListing,
    listSavedItems,
    saveListing,
    unsaveListing,
    listConversations,
    getConversation,
    sendMessage,
  ];
}
