/**
 * `/api/v1/admin/webhooks`
 *
 * GET  — list webhook subscriptions (the signing secret is never included
 *        in responses).
 * POST — register a webhook: `WH-xxx` public id plus a fresh
 *        `whsec_…` HMAC secret (base64url, 24 random bytes). The secret is
 *        returned nowhere; it lives only in the database.
 */
import { randomBytes } from "node:crypto";
import { OpenTroveError } from "@opentrove/core";
import { getDb, webhooks } from "@opentrove/db";
import { desc } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { webhookBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

const WEBHOOK_COLUMNS = {
  id: webhooks.id,
  publicId: webhooks.publicId,
  url: webhooks.url,
  events: webhooks.events,
  isActive: webhooks.isActive,
  deliveriesCount: webhooks.deliveriesCount,
  lastDeliveredAt: webhooks.lastDeliveredAt,
  createdAt: webhooks.createdAt,
};

export const GET = apiRoute({ auth: "admin" }, async () => {
  const items = await getDb()
    .select(WEBHOOK_COLUMNS)
    .from(webhooks)
    .orderBy(desc(webhooks.createdAt));
  return ok({ items }, { total: items.length });
});

function nextWebhookPublicId(): string {
  return `WH-${String(100 + Math.floor(Math.random() * 900))}`;
}

export const POST = apiRoute({ auth: "admin", body: webhookBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const db = getDb();
  const secret = `whsec_${randomBytes(24).toString("base64url")}`;

  // Only 900 three-digit ids exist, so retry on the rare unique collision.
  let row: typeof webhooks.$inferSelect | undefined;
  for (let attempt = 0; attempt < 5 && !row; attempt += 1) {
    try {
      const [inserted] = await db
        .insert(webhooks)
        .values({
          publicId: nextWebhookPublicId(),
          url: ctx.body.url,
          secret,
          events: ctx.body.events,
          isActive: ctx.body.isActive,
        })
        .returning();
      row = inserted;
    } catch (error) {
      const isUniqueViolation = (error as { code?: string }).code === "23505";
      if (!isUniqueViolation || attempt === 4) {
        throw error;
      }
    }
  }
  if (!row) throw new Error("Failed to create webhook");

  await writeAudit(db, {
    stream: "system",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "webhook.created",
    summary: `Webhook ${row.publicId} registered for ${row.url}`,
    targetType: "webhook",
    targetId: row.publicId,
    metadata: { url: row.url, events: row.events, isActive: row.isActive },
  });

  const { secret: _secret, ...safeWebhook } = row;
  return created({ webhook: safeWebhook });
});
