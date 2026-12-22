/**
 * `/api/v1/admin/moderation/[id]/assign`
 *
 * POST — assigns the listing to an admin/moderator (`assigneeId`) or
 * unassigns it (`assigneeId: null`). Audited on the moderation stream;
 * powers Assign-to-Me / Unassign in the Risk Inspector and the assignee
 * facet in the moderation queue.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb } from "@opentrove/db";
import { assignModeration } from "@/lib/api/admin-moderation";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { moderationAssignBodySchema } from "@/lib/api/schemas";

export const POST = apiRoute({ auth: "admin", body: moderationAssignBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const result = await assignModeration(
    getDb(),
    { userId: actor.userId, handle: actor.handle },
    ctx.params.id ?? "",
    ctx.body.assigneeId,
  );
  return ok(result);
});
