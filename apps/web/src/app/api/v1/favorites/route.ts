/**
 * `/api/v1/favorites`
 *
 * GET    — the actor's saved listings (keyset over `favorites` join).
 * POST   — save a listing.
 * DELETE — remove a saved listing.
 */
import { OpenTroveError } from "@opentrove/core";
import { favorites, getDb, listings } from "@opentrove/db";
import { and, desc, eq } from "drizzle-orm";
import { requireListing } from "@/lib/api/listings";
import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { favoriteBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "required", permission: "favorites:read" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const rows = await getDb()
    .select({
      savedAt: favorites.createdAt,
      listing: listings,
    })
    .from(favorites)
    .innerJoin(listings, eq(favorites.listingId, listings.id))
    .where(eq(favorites.userId, actor.userId))
    .orderBy(desc(favorites.createdAt))
    .limit(100);
  return ok(rows, { total: rows.length });
});

export const POST = apiRoute(
  {
    auth: "required",
    permission: "favorites:write",
    rateLimit: { limit: 30, windowMs: 60_000 },
    body: favoriteBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.body.listingId);
    const [saved] = await getDb()
      .insert(favorites)
      .values({ userId: actor.userId, listingId: listing.id })
      .onConflictDoNothing()
      .returning();
    if (saved) {
      await getDb()
        .update(listings)
        .set({ savesCount: (listing.savesCount ?? 0) + 1 })
        .where(eq(listings.id, listing.id));
    }
    return created({
      saved: saved !== undefined,
      listingId: listing.id,
      publicId: listing.publicId,
    });
  },
);

export const DELETE = apiRoute(
  { auth: "required", permission: "favorites:write", body: favoriteBodySchema },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.body.listingId);
    const removed = await getDb()
      .delete(favorites)
      .where(and(eq(favorites.userId, actor.userId), eq(favorites.listingId, listing.id)))
      .returning();
    if (removed.length > 0 && (listing.savesCount ?? 0) > 0) {
      await getDb()
        .update(listings)
        .set({ savesCount: listing.savesCount - 1 })
        .where(eq(listings.id, listing.id));
    }
    return ok({ removed: removed.length > 0, listingId: listing.id });
  },
);
