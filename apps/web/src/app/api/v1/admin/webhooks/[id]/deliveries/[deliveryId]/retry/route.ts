/**
 * `/api/v1/admin/webhooks/[id]/deliveries/[deliveryId]/retry`
 *
 * POST — 1-click retry: re-signs the stored `request_payload` with the
 * webhook's current HMAC-SHA256 secret, re-POSTs to the webhook's current
 * URL, records a NEW `webhook_deliveries` row with
 * `attempt = original.attempt + 1`, and writes the moderation audit row.
 * Truncated payloads are refused (they cannot be re-signed faithfully).
 */
import { OpenTroveError, retryWebhookDelivery } from "@opentrove/core";
import { getDb } from "@opentrove/db";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const POST = apiRoute({ auth: "admin" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const webhookId = ctx.params.id ?? "";
  const deliveryId = ctx.params.deliveryId ?? "";
  const db = getDb();

  const result = await retryWebhookDelivery(db, webhookId, deliveryId);

  await writeAudit(db, {
    stream: "system",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "webhook.delivery_retried",
    summary: `Delivery ${deliveryId.slice(0, 8)} attempt ${result.delivery.attempt} ${
      result.ok ? "delivered" : "failed"
    } (HTTP ${result.statusCode ?? "n/a"})`,
    targetType: "webhook",
    targetId: webhookId,
    metadata: {
      deliveryId,
      attempt: result.delivery.attempt,
      ok: result.ok,
      statusCode: result.statusCode,
      latencyMs: result.delivery.latencyMs,
    },
  });

  return ok({
    delivery: {
      id: result.delivery.id,
      webhookId: result.delivery.webhookId,
      event: result.delivery.event,
      attempt: result.delivery.attempt,
      ok: result.delivery.ok,
      statusCode: result.delivery.statusCode,
      latencyMs: result.delivery.latencyMs,
      responseBody: result.delivery.responseBody,
      errorText: result.delivery.errorText,
      requestPayload: result.delivery.requestPayload,
      createdAt: result.delivery.createdAt.toISOString(),
    },
    ok: result.ok,
    statusCode: result.statusCode,
  });
});
