/**
 * `/api/v1/admin/moderation/[id]/decide`
 *
 * POST — apply a single moderation decision to a listing (uuid, `AD-xxxxx`
 * public id, or slug): approve, reject, flag, pause, feature, or delete.
 * Core actions run through the shared `applyAdminDecision` helper, which
 * delegates to the moderation service (plugin hooks + audit trail);
 * feature/delete are admin-plane operations with their own audit rows.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb } from "@opentrove/db";
import { applyAdminDecision } from "@/lib/api/admin-moderation";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { moderationDecisionBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const POST = apiRoute({ auth: "admin", body: moderationDecisionBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const listing = await applyAdminDecision(getDb(), ctx.opentrove.hooks, actor, {
    listingId: ctx.params.id ?? "",
    action: ctx.body.action,
    note: ctx.body.note,
    tier: ctx.body.tier,
  });
  return ok({ listing, action: ctx.body.action });
});
