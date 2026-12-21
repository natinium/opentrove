/**
 * The Webhooks plugin: signs outgoing JSON payloads with HMAC-SHA256
 * (`X-OpenTrove-Signature`) and dispatches on listing, moderation,
 * report, and boost lifecycle events — with safe timeouts and
 * non-blocking error handling.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { type Webhook, webhookDeliveries, webhooks } from "@opentrove/db";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { OpenTroveError } from "../errors";
import type {
  BoostHookContext,
  KycAfterContext,
  ListingAfterContext,
  ModerationAfterContext,
  OpenTrovePlugin,
  PluginEndpointContext,
  ReportHookContext,
} from "./types";

export const WEBHOOKS_PLUGIN_ID = "opentrove-webhooks" as const;

export const WEBHOOK_EVENTS = [
  "listing.created",
  "listing.flagged",
  "listing.moderated",
  "report.created",
  "boost.paid",
  "kyc.verified",
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookPayload<TData = unknown> {
  id: string;
  event: WebhookEvent | "ping";
  createdAt: string;
  data: TData;
}

export const WebhooksOptionsSchema = z.object({
  signingAlgorithm: z.literal("hmac-sha256").default("hmac-sha256"),
  /** Per-delivery timeout. */
  timeoutMs: z.number().int().positive().default(5_000),
});

export type WebhooksOptions = z.infer<typeof WebhooksOptionsSchema>;

/** `requestPayload` jsonb is capped at 4 KB (serialized). */
const MAX_REQUEST_BYTES = 4_096;
/** `responseBody` text is capped at 2 KB. */
const MAX_RESPONSE_BYTES = 2_048;

/** Safely truncates stored response/error text to the ledger budget. */
function truncateText(value: string | null | undefined, maxBytes: number): string | null {
  if (!value) return null;
  // Multi-byte safe: slice by characters then verify encoded size.
  let text = value;
  while (Buffer.byteLength(text, "utf8") > maxBytes) {
    text = text.slice(0, Math.floor(text.length * 0.9));
  }
  return text.length === value.length ? text : `${text}…[truncated]`;
}

/**
 * Stores the signed request body as bounded JSONB. Payloads that fit are
 * stored verbatim (objects survive a JSONB round-trip); oversized ones
 * collapse into a marker object carrying a character preview.
 */
function truncatePayload(payload: WebhookPayload): Record<string, unknown> {
  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, "utf8") <= MAX_REQUEST_BYTES) {
    return payload as unknown as Record<string, unknown>;
  }
  const preview = truncateText(serialized, MAX_REQUEST_BYTES - 128) ?? "";
  return {
    truncated: true,
    event: payload.event,
    payloadId: payload.id,
    preview,
  };
}

/**
 * Signs a webhook body: `sha256=<hex digest>`. Exported so the admin
 * retry route can re-sign a stored payload with the current secret.
 */
export function signWebhookPayload(secret: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;
}

/** Constant-time signature verification. */
export function verifyWebhookSignature(secret: string, body: string, signature: string): boolean {
  const expected = Buffer.from(signWebhookPayload(secret, body), "utf8");
  const received = Buffer.from(signature, "utf8");
  if (expected.length !== received.length) {
    return false;
  }
  return timingSafeEqual(expected, received);
}

/**
 * Records one delivery attempt in the `webhook_deliveries` ledger. Never
 * throws — delivery bookkeeping must not break event dispatch.
 */
async function recordDelivery(
  db: PluginEndpointContext["db"],
  row: {
    webhookId: string;
    event: string;
    attempt: number;
    ok: boolean;
    statusCode: number | null;
    latencyMs: number | null;
    requestPayload: Record<string, unknown> | null;
    responseBody: string | null;
    errorText: string | null;
  },
): Promise<void> {
  try {
    await db.insert(webhookDeliveries).values(row);
  } catch {
    // Ledger write failures are swallowed: the dispatch outcome still
    // reaches the caller through the return value.
  }
}

/** Dispatches one event to every active webhook subscribed to it. */
export async function dispatchWebhookEvent(
  db: PluginEndpointContext["db"],
  event: WebhookEvent,
  data: unknown,
  options: WebhooksOptions,
): Promise<{ attempted: number; delivered: number }> {
  const targets = (await db.select().from(webhooks).where(eq(webhooks.isActive, true))).filter(
    (hook: Webhook) => hook.events.includes(event),
  );

  let delivered = 0;
  const attempts = await Promise.allSettled(
    targets.map(async (hook) => {
      const payload: WebhookPayload = {
        id: crypto.randomUUID(),
        event,
        createdAt: new Date().toISOString(),
        data,
      };
      const body = JSON.stringify(payload);
      const signature = signWebhookPayload(hook.secret, body);
      const requestPayload = truncatePayload(payload);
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
            "x-opentrove-event": event,
          },
          body,
          signal: AbortSignal.timeout(options.timeoutMs),
        });
        statusCode = response.status;
        okStatus = response.ok;
        // Bounded read: oversized subscriber bodies still land truncated.
        responseBody = truncateText(await response.text(), MAX_RESPONSE_BYTES);
        if (!okStatus) {
          errorText = `Subscriber responded HTTP ${response.status}`;
        }
      } catch (error) {
        errorText = error instanceof Error ? error.message : "Delivery failed";
      }
      const latencyMs = Date.now() - startedAt;

      await recordDelivery(db, {
        webhookId: hook.id,
        event,
        attempt: 1,
        ok: okStatus,
        statusCode,
        latencyMs,
        requestPayload,
        responseBody,
        errorText,
      });

      if (okStatus) {
        await db
          .update(webhooks)
          .set({
            deliveriesCount: sql`${webhooks.deliveriesCount} + 1`,
            lastDeliveredAt: new Date(),
          })
          .where(eq(webhooks.id, hook.id));
        delivered += 1;
      }
    }),
  );
  // Non-blocking error handling: failed deliveries never throw upstream.
  void attempts;

  return { attempted: targets.length, delivered };
}

/** Factory: `webhooksPlugin({ signingAlgorithm: 'hmac-sha256' })`. */
export function webhooksPlugin(
  rawOptions: Partial<WebhooksOptions> = {},
): OpenTrovePlugin<WebhooksOptions> {
  const parsed = WebhooksOptionsSchema.safeParse(rawOptions);
  if (!parsed.success) {
    throw OpenTroveError.validation("Invalid webhooks options", parsed.error.issues);
  }
  const options = parsed.data;

  return {
    id: WEBHOOKS_PLUGIN_ID,
    name: "OpenTrove Webhooks",
    version: "0.2.0",
    optionsSchema: WebhooksOptionsSchema,
    hooks: {
      async afterListingCreate(ctx: ListingAfterContext) {
        await dispatchWebhookEvent(
          ctx.db,
          "listing.created",
          {
            listing: {
              id: ctx.listing.id,
              publicId: ctx.listing.publicId,
              title: ctx.listing.title,
              status: ctx.listing.status,
              priceCents: ctx.listing.priceCents,
              currency: ctx.listing.currency,
            },
            seller: ctx.seller ? { id: ctx.seller.id, handle: ctx.seller.handle } : null,
          },
          options,
        );
      },
      async afterModerationDecision(ctx: ModerationAfterContext) {
        await dispatchWebhookEvent(
          ctx.db,
          "listing.moderated",
          {
            listing: { id: ctx.listing.id, publicId: ctx.listing.publicId },
            decision: ctx.decision,
          },
          options,
        );
        if (ctx.decision.action === "flag") {
          await dispatchWebhookEvent(
            ctx.db,
            "listing.flagged",
            {
              listing: {
                id: ctx.listing.id,
                publicId: ctx.listing.publicId,
                title: ctx.listing.title,
                riskScore: ctx.listing.riskScore,
                riskReasons: ctx.listing.riskReasons,
              },
            },
            options,
          );
        }
      },
      async onReportSubmitted(ctx: ReportHookContext) {
        await dispatchWebhookEvent(
          ctx.db,
          "report.created",
          {
            report: {
              id: ctx.report.id,
              publicId: ctx.report.publicId,
              reason: ctx.report.reason,
              severity: ctx.report.severity,
            },
            listing: ctx.listing ? { id: ctx.listing.id, publicId: ctx.listing.publicId } : null,
          },
          options,
        );
      },
      async onBoostPaid(ctx: BoostHookContext) {
        await dispatchWebhookEvent(
          ctx.db,
          "boost.paid",
          {
            transaction: {
              publicId: ctx.transaction.publicId,
              amountCents: ctx.transaction.amountCents,
              status: ctx.transaction.status,
            },
            listing: { publicId: ctx.listing.publicId, title: ctx.listing.title },
            tier: ctx.tier,
          },
          options,
        );
      },
      async afterKycVerified(ctx: KycAfterContext) {
        await dispatchWebhookEvent(
          ctx.db,
          "kyc.verified",
          {
            user: { id: ctx.user.id, handle: ctx.user.handle, kycStatus: ctx.user.kycStatus },
            from: ctx.from,
          },
          options,
        );
      },
    },
    endpoints: {
      "/ping": {
        method: "POST",
        path: "/ping",
        summary: "Generate (and optionally deliver) a signed ping payload.",
        adminOnly: true,
        async handler(ctx) {
          const input = z
            .object({
              url: z.string().url().optional(),
              secret: z.string().min(8).optional(),
              /** Ledger target: pass a webhook id to record the delivery. */
              webhookId: z.string().uuid().optional(),
              /** Attempt number of the recorded ledger row (default 1). */
              attempt: z.number().int().positive().default(1),
            })
            .safeParse(ctx.body ?? {});
          if (!input.success) {
            throw OpenTroveError.validation(
              "Invalid ping payload: provide an optional url, secret, webhookId and attempt",
              input.error.issues,
            );
          }

          const payload: WebhookPayload<{ ping: true }> = {
            id: crypto.randomUUID(),
            event: "ping",
            createdAt: new Date().toISOString(),
            data: { ping: true },
          };
          const body = JSON.stringify(payload);
          const secret = input.data.secret ?? "opentrove-ping";
          const signature = signWebhookPayload(secret, body);

          let delivered: boolean | undefined;
          let statusCode: number | undefined;
          if (input.data.url) {
            const startedAt = Date.now();
            let responseBody: string | null = null;
            let errorText: string | null = null;
            try {
              const response = await fetch(input.data.url, {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  "x-opentrove-signature": signature,
                  "x-opentrove-event": "ping",
                },
                body,
                signal: AbortSignal.timeout(options.timeoutMs),
              });
              statusCode = response.status;
              delivered = response.ok;
              responseBody = truncateText(await response.text(), MAX_RESPONSE_BYTES);
              if (!delivered) {
                errorText = `Subscriber responded HTTP ${response.status}`;
              }
            } catch (error) {
              delivered = false;
              errorText = error instanceof Error ? error.message : "Ping failed";
            }
            const latencyMs = Date.now() - startedAt;

            // Every outgoing dispatch lands in the ledger — pings included.
            if (input.data.webhookId) {
              await recordDelivery(ctx.db, {
                webhookId: input.data.webhookId,
                event: "ping",
                attempt: input.data.attempt,
                ok: delivered === true,
                statusCode: statusCode ?? null,
                latencyMs,
                requestPayload: truncatePayload(payload),
                responseBody,
                errorText,
              });
            }
          }

          return {
            status: 200,
            json: {
              algorithm: options.signingAlgorithm,
              signature,
              payload,
              delivered,
              statusCode,
            },
          };
        },
      },
      "/events": {
        method: "GET",
        path: "/events",
        summary: "List the supported webhook event names.",
        adminOnly: false,
        async handler() {
          return { status: 200, json: { events: WEBHOOK_EVENTS } };
        },
      },
    },
  };
}
