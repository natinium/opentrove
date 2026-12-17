/**
 * `/api/v1/admin/moderation/bulk`
 *
 * POST — apply a batch of moderation decisions (up to 50). Every decision
 * executes inside ONE drizzle transaction through the same
 * `applyAdminDecision` helper as the single-decide endpoint, so partial
 * failures are reported per item (`ok: false` + `error`) while the rest
 * of the batch still applies.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb } from "@opentrove/db";
import {
  type AdminDecisionOutcome,
  applyAdminDecision,
  decisionError,
} from "@/lib/api/admin-moderation";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { moderationBatchBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const POST = apiRoute({ auth: "admin", body: moderationBatchBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();

  const results = await getDb().transaction(async (tx) => {
    const outcomes: AdminDecisionOutcome[] = [];
    for (const decision of ctx.body.decisions) {
      try {
        await applyAdminDecision(tx, ctx.opentrove.hooks, actor, decision);
        outcomes.push({ listingId: decision.listingId, action: decision.action, ok: true });
      } catch (error) {
        outcomes.push({
          listingId: decision.listingId,
          action: decision.action,
          ok: false,
          error: decisionError(error),
        });
      }
    }
    return outcomes;
  });

  const applied = results.filter((outcome) => outcome.ok).length;
  return ok({ applied, results });
});
