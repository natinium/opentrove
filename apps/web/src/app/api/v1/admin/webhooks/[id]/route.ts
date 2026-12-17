/**
 * `/api/v1/admin/webhooks/[id]`
 *
 * PATCH  — update a webhook (uuid): url, events, active flag. The signing
 *          secret is immutable and never returned.
 * DELETE — remove a webhook. Both mutations are audited.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, webhooks } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { webhookUpdateBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const PATCH = apiRoute({ auth: "admin", body: webhookUpdateBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const webhookId = ctx.params.id ?? "";
  const db = getDb();

  const [updated] = await db
    .update(webhooks)
    .set({
      ...(ctx.body.url !== undefined ? { url: ctx.body.url } : {}),
      ...(ctx.body.events !== undefined ? { events: ctx.body.events } : {}),
      ...(ctx.body.isActive !== undefined ? { isActive: ctx.body.isActive } : {}),
    })
    .where(eq(webhooks.id, webhookId))
    .returning();
  if (!updated) throw OpenTroveError.notFound(`Webhook ${webhookId} not found`);

  await writeAudit(db, {
    stream: "system",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "webhook.updated",
    summary: `Webhook ${updated.publicId} updated (${Object.keys(ctx.body).join(", ")})`,
    targetType: "webhook",
    targetId: updated.publicId,
    metadata: { patch: ctx.body },
  });

  const { secret: _secret, ...safeWebhook } = updated;
  return ok({ webhook: safeWebhook });
});

export const DELETE = apiRoute({ auth: "admin" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const webhookId = ctx.params.id ?? "";
  const db = getDb();

  const [deleted] = await db.delete(webhooks).where(eq(webhooks.id, webhookId)).returning();
  if (!deleted) throw OpenTroveError.notFound(`Webhook ${webhookId} not found`);

  await writeAudit(db, {
    stream: "system",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "webhook.deleted",
    summary: `Webhook ${deleted.publicId} (${deleted.url}) removed`,
    targetType: "webhook",
    targetId: deleted.publicId,
    metadata: { url: deleted.url, events: deleted.events },
  });

  return ok({ deleted: true, publicId: deleted.publicId });
});
