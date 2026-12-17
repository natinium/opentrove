/**
 * `/api/v1/conversations/[id]/messages`
 *
 * GET  — ascending message history for a conversation the actor is part of.
 * POST — append a message and refresh `last_message_at`.
 */
import { OpenTroveError } from "@opentrove/core";
import { conversations, getDb, messages } from "@opentrove/db";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { sendMessageBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

async function requireConversation(id: string, actorId: string) {
  const [conversation] = await getDb()
    .select()
    .from(conversations)
    .where(eq(conversations.id, id))
    .limit(1);
  if (!conversation) {
    throw OpenTroveError.notFound("Conversation not found");
  }
  if (conversation.buyerId !== actorId && conversation.sellerId !== actorId) {
    throw OpenTroveError.forbidden("You are not a participant in this conversation");
  }
  return conversation;
}

export const GET = apiRoute(
  { auth: "required", permission: "conversations:read", query: listQuerySchema },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const conversation = await requireConversation(ctx.params.id ?? "", actor.userId);
    const rows = await getDb()
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversation.id))
      .orderBy(asc(messages.createdAt))
      .limit(ctx.query.limit);
    return ok(rows, { total: rows.length });
  },
);

export const POST = apiRoute(
  {
    auth: "required",
    permission: "conversations:write",
    rateLimit: { limit: 30, windowMs: 60_000 },
    body: sendMessageBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const conversation = await requireConversation(ctx.params.id ?? "", actor.userId);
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
    return created({ message });
  },
);
