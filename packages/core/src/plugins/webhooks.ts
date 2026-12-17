/**
 * The Webhooks plugin: signs outgoing JSON payloads with HMAC-SHA256
 * (`X-OpenTrove-Signature`) and dispatches on listing, moderation,
 * report, and boost lifecycle events — with safe timeouts and
 * non-blocking error handling.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { type Webhook, webhooks } from "@opentrove/db";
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

/** Signs a webhook body: `sha256=<hex digest>`. */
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
      if (!response.ok) {
        throw new Error(`Webhook ${hook.publicId} responded ${response.status}`);
      }
      await db
        .update(webhooks)
        .set({
          deliveriesCount: sql`${webhooks.deliveriesCount} + 1`,
          lastDeliveredAt: new Date(),
        })
        .where(eq(webhooks.id, hook.id));
      delivered += 1;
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
            })
            .safeParse(ctx.body ?? {});
          if (!input.success) {
            throw OpenTroveError.validation(
              "Invalid ping payload: provide an optional url and/or secret",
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
            } catch {
              delivered = false;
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
