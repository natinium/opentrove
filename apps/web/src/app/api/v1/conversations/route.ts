/**
 * `/api/v1/conversations`
 *
 * GET  — the actor's conversations (as buyer or seller) with last message.
 * POST — start (or resume) a conversation on a listing with an opening
 *        message. Buyers cannot message their own listings.
 */
import { OpenTroveError } from "@opentrove/core";
import { conversations, getDb, listings, messages } from "@opentrove/db";
import { desc, eq, or } from "drizzle-orm";
import { requireListing } from "@/lib/api/listings";
import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { startConversationBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "required", permission: "conversations:read" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const rows = await getDb()
    .select({
      id: conversations.id,
      listingId: conversations.listingId,
      buyerId: conversations.buyerId,
      sellerId: conversations.sellerId,
      lastMessageAt: conversations.lastMessageAt,
      createdAt: conversations.createdAt,
      listingPublicId: listings.publicId,
      listingTitle: listings.title,
    })
    .from(conversations)
    .innerJoin(listings, eq(conversations.listingId, listings.id))
    .where(or(eq(conversations.buyerId, actor.userId), eq(conversations.sellerId, actor.userId)))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(50);
  return ok(rows, { total: rows.length });
});

export const POST = apiRoute(
  {
    auth: "required",
    permission: "conversations:write",
    rateLimit: { limit: 15, windowMs: 60_000 },
    body: startConversationBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.body.listingId);
    if (listing.userId === actor.userId) {
      throw OpenTroveError.validation("You cannot start a conversation on your own listing");
    }

    const [conversation] = await getDb()
      .insert(conversations)
      .values({
        listingId: listing.id,
        buyerId: actor.userId,
        sellerId: listing.userId,
      })
      .onConflictDoUpdate({
        target: [conversations.listingId, conversations.buyerId],
        set: { lastMessageAt: new Date() },
      })
      .returning();
    if (!conversation) throw new Error("Failed to upsert conversation");

    const [message] = await getDb()
      .insert(messages)
      .values({
        conversationId: conversation.id,
        senderId: actor.userId,
        body: ctx.body.body,
      })
      .returning();

    await getDb()
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, conversation.id));

    return created({ conversation, message });
  },
);
