/**
 * `/api/v1/favorites/[listingId]`
 *
 * DELETE — remove a saved listing (by listing uuid, public id, or slug).
 * Keeps `listings.savesCount` in sync with the favorites table.
 */
import { OpenTroveError } from "@opentrove/core";
import { favorites, getDb, listings } from "@opentrove/db";
import { and, eq } from "drizzle-orm";
import { requireListing } from "@/lib/api/listings";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const DELETE = apiRoute(
  { auth: "required", permission: "favorites:write", rateLimit: { limit: 30, windowMs: 60_000 } },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.params.listingId ?? "");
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
    return ok({ removed: removed.length > 0, listingId: listing.id, publicId: listing.publicId });
  },
);
