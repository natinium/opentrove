/**
 * `/api/v1/admin/users/[id]/kyc`
 *
 * POST — set a user's KYC status (unverified | pending | verified).
 * Verifying also lifts the trust score to at least 85 (`greatest` in SQL,
 * never lowering an existing higher score). Audited on the trust stream.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, user } from "@opentrove/db";
import { eq, sql } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { kycStatusBodySchema } from "@/lib/api/schemas";

export const POST = apiRoute({ auth: "admin", body: kycStatusBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const userId = ctx.params.id ?? "";
  const db = getDb();

  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) throw OpenTroveError.notFound(`User ${userId} not found`);

  const [updated] = await db
    .update(user)
    .set({
      kycStatus: ctx.body.status,
      // A verified identity guarantees a trust floor of 85.
      ...(ctx.body.status === "verified"
        ? { trustScore: sql`greatest(${user.trustScore}, 85)` }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(user.id, target.id))
    .returning();
  if (!updated) throw new Error("Failed to update KYC status");

  await writeAudit(db, {
    stream: "trust",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: `user.kyc_${ctx.body.status}`,
    summary: `KYC status for @${target.handle} set to ${ctx.body.status}`,
    targetType: "user",
    targetId: target.handle,
    metadata: { from: target.kycStatus, to: ctx.body.status },
  });

  // Fresh verifications fan out to `kyc.verified` webhook subscribers.
  if (ctx.body.status === "verified" && target.kycStatus !== "verified") {
    await ctx.opentrove.hooks.afterKycVerified({
      db,
      user: updated,
      from: target.kycStatus,
    });
  }

  return ok({ user: updated });
});
