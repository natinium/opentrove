/**
 * `/api/v1/admin/users/[id]/revoke-sessions`
 *
 * POST — revoke every Better Auth session belonging to a user through the
 * admin plugin (`revokeUserSessions`), which also invalidates the derived
 * bearer/session cookies. The action is audited on the moderation stream;
 * when the plugin cannot run (e.g. API-key caller without a forwardable
 * session), the session rows are deleted directly so the outcome stays
 * authoritative either way.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, session, user } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { getAuth } from "@/lib/auth";

export const POST = apiRoute({ auth: "admin" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const userId = ctx.params.id ?? "";
  const db = getDb();

  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) throw OpenTroveError.notFound(`User ${userId} not found`);

  // Count the sessions we are about to revoke (best effort; the admin
  // plugin is still the authoritative revoker).
  const sessionRows = await db
    .select({ id: session.id })
    .from(session)
    .where(eq(session.userId, target.id));
  const revoked = sessionRows.length;

  try {
    await getAuth().api.revokeUserSessions({
      headers: ctx.request.headers,
      body: { userId: target.id },
    });
  } catch {
    // Better Auth could not run (e.g. API-key caller without a forwardable
    // session); fall back to deleting the session rows directly.
    await db.delete(session).where(eq(session.userId, target.id));
  }

  await writeAudit(db, {
    stream: "moderation",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "user.sessions_revoked",
    summary: `Revoked ${revoked} session${revoked === 1 ? "" : "s"} for @${target.handle}`,
    targetType: "user",
    targetId: target.handle,
    metadata: { revoked },
  });

  return ok({ user: target, revoked });
});
