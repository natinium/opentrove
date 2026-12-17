/**
 * `/api/v1/admin/users/[id]`
 *
 * PATCH — update a user's governance fields: role (user | moderator |
 * admin), trust score, location city, and bio. Every change lands in the
 * moderation audit stream.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, user } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminUpdateUserBodySchema } from "@/lib/api/schemas";

export const PATCH = apiRoute({ auth: "admin", body: adminUpdateUserBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const userId = ctx.params.id ?? "";
  const db = getDb();

  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) throw OpenTroveError.notFound(`User ${userId} not found`);

  // Guardrail: an admin may not demote (or elevate) their own role — that
  // path is a classic foot-gun that can lock the platform out of staff.
  if (ctx.body.role !== undefined && target.id === actor.userId) {
    throw OpenTroveError.validation("You cannot change your own role");
  }

  const [updated] = await db
    .update(user)
    .set({
      ...(ctx.body.role !== undefined ? { role: ctx.body.role } : {}),
      ...(ctx.body.trustScore !== undefined ? { trustScore: ctx.body.trustScore } : {}),
      ...(ctx.body.locationCity !== undefined ? { locationCity: ctx.body.locationCity } : {}),
      ...(ctx.body.bio !== undefined ? { bio: ctx.body.bio } : {}),
      updatedAt: new Date(),
    })
    .where(eq(user.id, target.id))
    .returning();
  if (!updated) throw new Error("Failed to update user");

  await writeAudit(db, {
    stream: "moderation",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "user.updated",
    summary: `Updated user @${target.handle} (${Object.keys(ctx.body).join(", ")})`,
    targetType: "user",
    targetId: target.handle,
    metadata: { patch: ctx.body, from: { role: target.role, trustScore: target.trustScore } },
  });

  return ok({ user: updated });
});
