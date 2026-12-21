/**
 * `/api/v1/admin/users/[id]/sessions/[sessionId]`
 *
 * DELETE — revoke ONE Better Auth session through the admin plugin
 * (`revokeUserSession`), falling back to deleting the row directly when
 * the plugin cannot run (e.g. API-key caller without a forwardable
 * session). Audited on the moderation stream. The inspected user's own
 * current admin session is protected: revoking it would strand the
 * operator mid-triage, so the endpoint refuses it.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, session, user } from "@opentrove/db";
import { and, eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { getAuth } from "@/lib/auth";

export const DELETE = apiRoute({ auth: "admin" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const userId = ctx.params.id ?? "";
  const sessionId = ctx.params.sessionId ?? "";
  const db = getDb();

  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) throw OpenTroveError.notFound(`User ${userId} not found`);

  // The session token stays server-side only (it is the credential the
  // admin plugin needs; it is never returned or logged).
  const [row] = await db
    .select({ id: session.id, token: session.token })
    .from(session)
    .where(and(eq(session.id, sessionId), eq(session.userId, target.id)))
    .limit(1);
  if (!row) throw OpenTroveError.notFound(`Session ${sessionId} not found`);

  // Guardrail: an operator revoking the session they are browsing with
  // would kill their own admin login mid-investigation.
  if (target.id === actor.userId) {
    throw OpenTroveError.validation("You cannot revoke your own current session");
  }

  let revokedViaPlugin = true;
  try {
    await getAuth().api.revokeUserSession({
      headers: ctx.request.headers,
      body: { sessionToken: row.token },
    });
  } catch {
    revokedViaPlugin = false;
    await db.delete(session).where(eq(session.id, sessionId));
  }

  await writeAudit(db, {
    stream: "moderation",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "user.session_revoked",
    summary: `Revoked one session for @${target.handle}`,
    targetType: "user",
    targetId: target.handle,
    metadata: { sessionId, revokedViaPlugin },
  });

  return ok({ user: target, sessionId, revoked: true });
});
