/**
 * Webhook delivery operations: 1-click retry of a stored delivery and
 * the 30-day retention cleanup used by the ops cron route.
 *
 * Retry semantics: the stored `request_payload` is re-serialized and
 * re-signed with the webhook's CURRENT secret (secrets are immutable, but
 * re-signing keeps the guarantee that the subscriber can verify whatever
 * bytes we actually send), re-POSTed to the webhook's current URL, and a
 * NEW ledger row lands with `attempt = original.attempt + 1`.
 */
import { type OpenTroveDatabase, webhookDeliveries, webhooks } from "@opentrove/db";
import { eq, lt, sql } from "drizzle-orm";
import { OpenTroveError } from "../errors";
import { signWebhookPayload } from "../plugins/webhooks";

export interface RetryDeliveryResult {
  delivery: typeof webhookDeliveries.$inferSelect;
  ok: boolean;
  statusCode: number | null;
}

/** Resends one stored delivery and records the new attempt in the ledger. */
export async function retryWebhookDelivery(
  db: OpenTroveDatabase,
  webhookId: string,
  deliveryId: string,
  options: { timeoutMs?: number } = {},
): Promise<RetryDeliveryResult> {
  const [hook] = await db.select().from(webhooks).where(eq(webhooks.id, webhookId)).limit(1);
  if (!hook) throw OpenTroveError.notFound(`Webhook ${webhookId} not found`);

  const [original] = await db
    .select()
    .from(webhookDeliveries)
    .where(
      sql`${webhookDeliveries.id} = ${deliveryId} and ${webhookDeliveries.webhookId} = ${webhookId}`,
    )
    .limit(1);
  if (!original) {
    throw OpenTroveError.notFound(`Delivery ${deliveryId} not found for webhook ${webhookId}`);
  }

  // Truncated payloads cannot be re-signed faithfully — retry refuses.
  const storedPayload = original.requestPayload;
  if (!storedPayload || storedPayload.truncated === true) {
    throw OpenTroveError.validation(
      "The stored payload was truncated and cannot be re-signed; trigger a fresh ping instead",
    );
  }

  const body = JSON.stringify(storedPayload);
  const signature = signWebhookPayload(hook.secret, body);
  const startedAt = Date.now();
  let okStatus = false;
  let statusCode: number | null = null;
  let responseBody: string | null = null;
  let errorText: string | null = null;
  try {
    const response = await fetch(hook.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-opentrove-signature": signature,
        "x-opentrove-event": String((storedPayload as { event?: string }).event ?? original.event),
      },
      body,
      signal: AbortSignal.timeout(options.timeoutMs ?? 5_000),
    });
    statusCode = response.status;
    okStatus = response.ok;
    responseBody = await response
      .text()
      .then((text) => text.slice(0, 2048))
      .catch(() => null);
    if (!okStatus) {
      errorText = `Retry responded HTTP ${response.status}`;
    }
  } catch (error) {
    errorText = error instanceof Error ? error.message : "Retry failed";
  }
  const latencyMs = Date.now() - startedAt;

  const [inserted] = await db
    .insert(webhookDeliveries)
    .values({
      webhookId: hook.id,
      event: original.event,
      attempt: original.attempt + 1,
      ok: okStatus,
      statusCode,
      latencyMs,
      requestPayload: storedPayload,
      responseBody,
      errorText,
    })
    .returning();
  if (!inserted) {
    throw new Error("Failed to record the retry delivery");
  }
  const row = inserted;

  if (okStatus) {
    await db
      .update(webhooks)
      .set({ deliveriesCount: sql`${webhooks.deliveriesCount} + 1`, lastDeliveredAt: new Date() })
      .where(eq(webhooks.id, hook.id));
  }

  return { delivery: row, ok: okStatus, statusCode };
}

/** Deletes ledger rows older than `retentionDays`; returns the removed count. */
export async function cleanupOldWebhookDeliveries(
  db: OpenTroveDatabase,
  retentionDays: number,
): Promise<{ deleted: number }> {
  if (!Number.isFinite(retentionDays) || retentionDays <= 0) {
    throw OpenTroveError.validation("retentionDays must be a positive number");
  }
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
  const removed = await db
    .delete(webhookDeliveries)
    .where(lt(webhookDeliveries.createdAt, cutoff))
    .returning({ id: webhookDeliveries.id });
  return { deleted: removed.length };
}

/** Success-rate summary + paginated ledger for one webhook. */
export interface DeliveryPage {
  items: Array<{
    id: string;
    event: string;
    attempt: number;
    ok: boolean;
    statusCode: number | null;
    latencyMs: number | null;
    responseBody: string | null;
    errorText: string | null;
    requestPayload: Record<string, unknown> | null;
    createdAt: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
  summary: {
    totalDeliveries: number;
    successful: number;
    failed: number;
    successRate: number;
    lastAttemptAt: string | null;
  };
}

export async function listWebhookDeliveries(
  db: OpenTroveDatabase,
  webhookId: string,
  params: { page?: number; pageSize?: number } = {},
): Promise<DeliveryPage> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 10));

  const [hook] = await db.select().from(webhooks).where(eq(webhooks.id, webhookId)).limit(1);
  if (!hook) throw OpenTroveError.notFound(`Webhook ${webhookId} not found`);

  const [summaryRow] = await db
    .select({
      total: sql<number>`count(*)::int`,
      successful: sql<number>`(count(*) filter (where ${webhookDeliveries.ok}))::int`,
      failed: sql<number>`(count(*) filter (where not ${webhookDeliveries.ok}))::int`,
      lastAttemptAt: sql<string | null>`max(${webhookDeliveries.createdAt})`,
    })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.webhookId, webhookId));

  const items = await db
    .select()
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.webhookId, webhookId))
    .orderBy(sql`${webhookDeliveries.createdAt} desc`)
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const total = summaryRow?.total ?? 0;
  const successful = summaryRow?.successful ?? 0;
  return {
    items: items.map((row) => ({
      id: row.id,
      event: row.event,
      attempt: row.attempt,
      ok: row.ok,
      statusCode: row.statusCode,
      latencyMs: row.latencyMs,
      responseBody: row.responseBody,
      errorText: row.errorText,
      requestPayload: row.requestPayload,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    summary: {
      totalDeliveries: total,
      successful,
      failed: summaryRow?.failed ?? 0,
      successRate: total > 0 ? successful / total : 1,
      lastAttemptAt: summaryRow?.lastAttemptAt
        ? new Date(summaryRow.lastAttemptAt).toISOString()
        : null,
    },
  };
}
