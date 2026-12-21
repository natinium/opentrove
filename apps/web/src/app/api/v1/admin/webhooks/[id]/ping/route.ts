/**
 * `/api/v1/admin/webhooks/[id]/ping`
 *
 * POST — deliver a signed `ping` payload to a webhook's URL through the
 * webhooks plugin endpoint (`POST /ping`), which performs the delivery
 * and returns the generated signature. Delivery counters are managed by
 * the plugin; this route only audits the attempt. If the plugin invoke
 * throws, the route still answers 200 with `{ delivered: false }`.
 */
import { OpenTroveError, type PluginEndpointResult } from "@opentrove/core";
import { getDb, webhooks } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const POST = apiRoute({ auth: "admin" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const webhookId = ctx.params.id ?? "";
  const db = getDb();

  const [webhook] = await db.select().from(webhooks).where(eq(webhooks.id, webhookId)).limit(1);
  if (!webhook) throw OpenTroveError.notFound(`Webhook ${webhookId} not found`);

  let result: PluginEndpointResult;
  try {
    result = await ctx.opentrove.endpoints.invoke("opentrove-webhooks", "POST", "/ping", {
      role: "admin",
      body: { url: webhook.url, secret: webhook.secret, webhookId: webhook.id, attempt: 1 },
    });
  } catch (error) {
    await writeAudit(db, {
      stream: "system",
      actorId: actor.userId,
      actorLabel: actor.handle,
      action: "webhook.pinged",
      summary: `Ping to webhook ${webhook.publicId} could not be sent`,
      targetType: "webhook",
      targetId: webhook.publicId,
      metadata: { url: webhook.url, delivered: false },
    });
    return ok({
      delivered: false,
      error: error instanceof Error ? error.message : "Ping failed",
    });
  }

  const delivered = Boolean((result.json as { delivered?: boolean }).delivered);
  const statusCode = (result.json as { statusCode?: number }).statusCode;
  await writeAudit(db, {
    stream: "system",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "webhook.pinged",
    summary: `Ping to webhook ${webhook.publicId} ${delivered ? "delivered" : "not delivered"}`,
    targetType: "webhook",
    targetId: webhook.publicId,
    metadata: { url: webhook.url, delivered, statusCode: statusCode ?? null },
  });
  // Aligned with the SDK `WebhookPingResult`: ok / statusCode / error.
  return ok({
    ok: delivered,
    ...(statusCode !== undefined ? { statusCode } : {}),
    error: delivered
      ? null
      : `Endpoint unreachable or answered ${statusCode ?? "without a status"}`,
  });
});
