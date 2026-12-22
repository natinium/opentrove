/**
 * `/api/v1/admin/users/[id]/ban`
 *
 * POST — ban or unban a user. With a JSON body (`banReason`, optional
 * `banExpiresInDays`) the user is banned; with an absent or empty body the
 * call is treated as an UNBAN.
 *
 * Both paths call the Better Auth admin APIs first (`banUser` /
 * `unbanUser`, forwarding the caller's session so the plugin's own admin
 * check and session-revocation run), then update the `user` row directly
 * with `banned` / `banReason` / `banExpires` so our columns are guaranteed
 * to agree even when the plugin cannot run (e.g. API-key callers or
 * moderators, which Better Auth's default role model does not license).
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, listings, user } from "@opentrove/db";
import { and, eq, inArray } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { banUserBodySchema } from "@/lib/api/schemas";
import { getAuth } from "@/lib/auth";

/** Parses the raw request body: `undefined` when absent, `null` for a JSON null. */
async function readBody(request: Request): Promise<unknown> {
  const text = await request.text().catch(() => "");
  if (!text.trim()) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw OpenTroveError.validation("Request body must be valid JSON");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const POST = apiRoute({ auth: "admin" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const userId = ctx.params.id ?? "";
  const db = getDb();

  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) throw OpenTroveError.notFound(`User ${userId} not found`);

  const rawBody = await readBody(ctx.request);
  const isEmpty =
    rawBody === undefined ||
    rawBody === null ||
    (isRecord(rawBody) && Object.keys(rawBody).length === 0);

  if (isEmpty) {
    // --- Unban -------------------------------------------------------
    try {
      await getAuth().api.unbanUser({ headers: ctx.request.headers, body: { userId: target.id } });
    } catch {
      // Better Auth could not run (no forwardable session / role model);
      // the direct table update below is authoritative.
    }
    const [updated] = await db
      .update(user)
      .set({ banned: false, banReason: null, banExpires: null, updatedAt: new Date() })
      .where(eq(user.id, target.id))
      .returning();
    if (!updated) throw new Error("Failed to unban user");

    await writeAudit(db, {
      stream: "moderation",
      actorId: actor.userId,
      actorLabel: actor.handle,
      action: "user.unbanned",
      summary: `User @${target.handle} unbanned`,
      targetType: "user",
      targetId: target.handle,
      metadata: { banReason: target.banReason },
    });
    return ok({ user: updated, banned: false });
  }

  // --- Ban -------------------------------------------------------------
  const parsed = banUserBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw OpenTroveError.validation("Invalid ban payload", parsed.error.issues);
  }
  if (target.id === actor.userId) {
    throw OpenTroveError.validation("You cannot ban yourself");
  }
  const banExpires = parsed.data.banExpiresInDays
    ? new Date(Date.now() + parsed.data.banExpiresInDays * 86_400_000)
    : null;

  try {
    await getAuth().api.banUser({
      headers: ctx.request.headers,
      body: {
        userId: target.id,
        banReason: parsed.data.banReason,
        // Better Auth v1.7 takes the ban window in seconds.
        ...(parsed.data.banExpiresInDays
          ? { banExpiresIn: parsed.data.banExpiresInDays * 86_400 }
          : {}),
      },
    });
  } catch {
    // See unban note above — the direct table update below is authoritative.
  }

  const [updated] = await db
    .update(user)
    .set({
      banned: true,
      banReason: parsed.data.banReason,
      // `null` clears any stale expiry left by an earlier ban.
      banExpires,
      updatedAt: new Date(),
    })
    .where(eq(user.id, target.id))
    .returning();
  if (!updated) throw new Error("Failed to ban user");

  // 9C-7: optionally pull the member's live (approved) listings offline so
  // banned sellers cannot keep transacting through already-published posts.
  let unlistedCount = 0;
  if (parsed.data.unlistListings === true) {
    const unlisted = await db
      .update(listings)
      .set({ status: "paused", statusChangedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(listings.userId, target.id), inArray(listings.status, ["approved"])))
      .returning({ id: listings.id });
    unlistedCount = unlisted.length;
  }

  await writeAudit(db, {
    stream: "moderation",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "user.banned",
    summary: `User @${target.handle} banned: ${parsed.data.banReason}`,
    targetType: "user",
    targetId: target.handle,
    metadata: {
      banReason: parsed.data.banReason,
      banExpiresInDays: parsed.data.banExpiresInDays ?? null,
      unlistedCount,
    },
  });
  return ok({ user: updated, banned: true, unlistedCount });
});
