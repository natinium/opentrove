/**
 * `/api/v1/me`
 *
 * GET   — the actor's profile (Better Auth session user + marketplace
 *         fields; governance fields are read-only by design).
 * PATCH — edit the actor's own profile fields (name, image, phone, city,
 *         bio, handle). Uses the Better Auth `updateUser` server API so
 *         validation and hooks stay in one place.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, user, userPreferences } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { updateMeBodySchema } from "@/lib/api/schemas";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function withPreferences<T extends Record<string, unknown>>(profile: T, userId: string) {
  const [preferences] = await getDb()
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);
  return { ...profile, preferences: preferences ?? null };
}

export const GET = apiRoute({ auth: "required" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const session = await getAuth().api.getSession({ headers: ctx.request.headers });
  if (!session?.user) throw OpenTroveError.unauthorized();
  return ok(await withPreferences(session.user as Record<string, unknown>, actor.userId));
});

export const PATCH = apiRoute(
  {
    auth: "required",
    permission: "me:update",
    rateLimit: { limit: 10, windowMs: 60_000 },
    body: updateMeBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const result = await getAuth().api.updateUser({
      headers: ctx.request.headers,
      body: {
        name: ctx.body.name,
        image: ctx.body.image ?? undefined,
        handle: ctx.body.handle,
        phone: ctx.body.phone,
        locationCity: ctx.body.locationCity,
        bio: ctx.body.bio,
      },
    });
    if (!result.status) {
      throw OpenTroveError.validation("Profile update failed");
    }
    // `updateUser` returns only `{ status }`; read back the fresh row.
    const [profile] = await getDb().select().from(user).where(eq(user.id, actor.userId)).limit(1);
    if (!profile) throw OpenTroveError.notFound("User disappeared");
    return ok(await withPreferences(profile as unknown as Record<string, unknown>, actor.userId));
  },
);
