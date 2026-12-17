/**
 * `/api/v1/favorites`
 *
 * GET  — the actor's saved listings (keyset over `favorites` join).
 * POST — save a listing.
 * Removing a favorite lives at `DELETE /api/v1/favorites/[listingId]`.
 */
import { OpenTroveError } from "@opentrove/core";
import { categories, favorites, getDb, listings, locations, user } from "@opentrove/db";
import { desc, eq, sql } from "drizzle-orm";
import { requireListing } from "@/lib/api/listings";
import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { favoriteBodySchema } from "@/lib/api/schemas";

export const GET = apiRoute({ auth: "required", permission: "favorites:read" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const rows = await getDb()
    .select({
      savedAt: favorites.createdAt,
      listing: {
        id: listings.id,
        publicId: listings.publicId,
        slug: listings.slug,
        title: listings.title,
        description: listings.description,
        priceCents: listings.priceCents,
        currency: listings.currency,
        priceSuffix: listings.priceSuffix,
        condition: listings.condition,
        status: listings.status,
        featured: listings.featured,
        featuredTier: listings.featuredTier,
        isNegotiable: listings.isNegotiable,
        riskScore: listings.riskScore,
        attributes: listings.attributes,
        viewsCount: listings.viewsCount,
        savesCount: listings.savesCount,
        createdAt: listings.createdAt,
        imageUrl: sql<string | null>`(
          select li.url from listing_images li
          where li.listing_id = ${listings.id}
          order by li.position asc
          limit 1
        )`,
        sellerId: user.id,
        sellerHandle: user.handle,
        sellerName: user.name,
        sellerKyc: user.kycStatus,
        sellerTrust: user.trustScore,
        categorySlug: categories.slug,
        categoryName: categories.name,
        categoryIcon: categories.icon,
        locationSlug: locations.slug,
        locationName: locations.name,
      },
    })
    .from(favorites)
    .innerJoin(listings, eq(favorites.listingId, listings.id))
    .innerJoin(user, eq(listings.userId, user.id))
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .where(eq(favorites.userId, actor.userId))
    .orderBy(desc(favorites.createdAt))
    .limit(100);
  // Flatten the nested seller/category/location columns onto the wire shape
  // (identical to `SearchItem` from the storefront search feed).
  const items = rows.map((row) => ({
    savedAt: row.savedAt,
    listing: {
      ...row.listing,
      seller: {
        id: row.listing.sellerId,
        handle: row.listing.sellerHandle,
        name: row.listing.sellerName,
        kycStatus: row.listing.sellerKyc,
        trustScore: row.listing.sellerTrust,
      },
      category: {
        slug: row.listing.categorySlug,
        name: row.listing.categoryName,
        icon: row.listing.categoryIcon,
      },
      location:
        row.listing.locationSlug && row.listing.locationName
          ? { slug: row.listing.locationSlug, name: row.listing.locationName }
          : null,
    },
  }));
  return ok(items, { total: items.length });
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
