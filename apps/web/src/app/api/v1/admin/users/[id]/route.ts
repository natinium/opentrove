/**
 * `/api/v1/admin/users/[id]`
 *
 * GET — the User Investigation payload for the `/admin/users` drawer:
 * profile, trust/KYC, listings summary (status counts + recent), reports
 * targeting this user's listings, recent audit entries touching this user,
 * active Better Auth sessions (id, userAgent, ipAddress, expiresAt,
 * createdAt — **the session `token` is never exposed**), and API-key
 * metadata (name, prefix, enabled, lastRequest — **never key hashes or
 * permissions**).
 *
 * PATCH — update a user's governance fields: role (user | moderator |
 * admin), trust score, location city, and bio. Every change lands in the
 * moderation audit stream.
 */
import { OpenTroveError } from "@opentrove/core";
import { apikey, auditLogs, getDb, listings, reports, session, user } from "@opentrove/db";
import { and, count, desc, eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminUpdateUserBodySchema } from "@/lib/api/schemas";

export const GET = apiRoute({ auth: "admin" }, async (ctx) => {
  const userId = ctx.params.id ?? "";
  const db = getDb();

  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) throw OpenTroveError.notFound(`User ${userId} not found`);

  // Listings summary: status counts + the 5 most recent rows.
  const listingCounts = await db
    .select({ status: listings.status, count: count() })
    .from(listings)
    .where(eq(listings.userId, target.id))
    .groupBy(listings.status);
  const recentListings = await db
    .select({
      publicId: listings.publicId,
      title: listings.title,
      status: listings.status,
      priceCents: listings.priceCents,
      riskScore: listings.riskScore,
      createdAt: listings.createdAt,
    })
    .from(listings)
    .where(eq(listings.userId, target.id))
    .orderBy(desc(listings.createdAt))
    .limit(5);

  // Reports targeting this user's listings (join through listings).
  const reportCounts = await db
    .select({ status: reports.status, count: count() })
    .from(reports)
    .innerJoin(listings, eq(reports.listingId, listings.id))
    .where(eq(listings.userId, target.id))
    .groupBy(reports.status);
  const recentReports = await db
    .select({
      publicId: reports.publicId,
      reason: reports.reason,
      severity: reports.severity,
      status: reports.status,
      listingPublicId: listings.publicId,
      createdAt: reports.createdAt,
    })
    .from(reports)
    .innerJoin(listings, eq(reports.listingId, listings.id))
    .where(eq(listings.userId, target.id))
    .orderBy(desc(reports.createdAt))
    .limit(5);

  // Recent audit entries touching this user (target handle is the audit key).
  const auditEntries = await db
    .select({
      publicId: auditLogs.publicId,
      stream: auditLogs.stream,
      action: auditLogs.action,
      summary: auditLogs.summary,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(and(eq(auditLogs.targetType, "user"), eq(auditLogs.targetId, target.handle)))
    .orderBy(desc(auditLogs.createdAt))
    .limit(8);

  // Active sessions — the raw `token` column is deliberately NOT selected.
  const sessions = await db
    .select({
      id: session.id,
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
      impersonatedBy: session.impersonatedBy,
    })
    .from(session)
    .where(eq(session.userId, target.id))
    .orderBy(desc(session.createdAt));

  // API keys — metadata only: never `key`, never `permissions`/`metadata`.
  const keys = await db
    .select({
      id: apikey.id,
      name: apikey.name,
      prefix: apikey.prefix,
      start: apikey.start,
      enabled: apikey.enabled,
      lastRequest: apikey.lastRequest,
      createdAt: apikey.createdAt,
    })
    .from(apikey)
    .where(eq(apikey.referenceId, target.id))
    .orderBy(desc(apikey.createdAt));

  const sumCounts = (rows: Array<{ status: string; count: number }>) =>
    Object.fromEntries(rows.map((row) => [row.status, row.count])) as Record<string, number>;

  return ok({
    user: target,
    listingsSummary: {
      counts: sumCounts(listingCounts as Array<{ status: string; count: number }>),
      total: listingCounts.reduce((sum, row) => sum + Number(row.count), 0),
      recent: recentListings,
    },
    reportsSummary: {
      counts: sumCounts(reportCounts as Array<{ status: string; count: number }>),
      total: reportCounts.reduce((sum, row) => sum + Number(row.count), 0),
      recent: recentReports,
    },
    auditLogs: auditEntries,
    sessions,
    apiKeys: keys,
  });
});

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
