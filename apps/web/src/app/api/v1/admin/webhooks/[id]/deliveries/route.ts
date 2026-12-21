/**
 * `/api/v1/admin/webhooks/[id]/deliveries`
 *
 * GET — paginated `webhook_deliveries` ledger for one webhook plus a
 * success-rate summary (total / successful / failed / successRate /
 * lastAttemptAt). `?page=&pageSize=` (pageSize 1-50, default 10). The
 * summary rides on the envelope `meta`; the page items are the `data`.
 */
import { listWebhookDeliveries } from "@opentrove/core";
import { getDb } from "@opentrove/db";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminWebhookDeliveriesQuerySchema } from "@/lib/api/schemas";

export const GET = apiRoute(
  { auth: "admin", query: adminWebhookDeliveriesQuerySchema },
  async (ctx) => {
    const result = await listWebhookDeliveries(getDb(), ctx.params.id ?? "", {
      page: ctx.query.page,
      pageSize: ctx.query.pageSize,
    });
    return ok(result.items, {
      deliveriesSummary: result.summary,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    });
  },
);
