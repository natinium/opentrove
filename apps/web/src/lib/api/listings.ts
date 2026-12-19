/**
 * Listing helpers shared by `/api/v1/listings*` routes: id resolution
 * (uuid, `AD-XXXXX` public id, or slug), and response serialization.
 */

import { OpenTroveError } from "@opentrove/core";
import type { Listing } from "@opentrove/db";
import {
  categories,
  getDb,
  listingImages,
  listings,
  locations,
  user,
  userPreferences,
} from "@opentrove/db";
import { eq, or, sql } from "drizzle-orm";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves a listing by uuid, `publicId` (`AD-4821`) or slug. Throws
 * `NOT_FOUND` when nothing matches.
 */
export async function requireListing(idOrPublicIdOrSlug: string): Promise<Listing> {
  if (UUID_RE.test(idOrPublicIdOrSlug)) {
    const [row] = await getDb()
      .select()
      .from(listings)
      .where(eq(listings.id, idOrPublicIdOrSlug))
      .limit(1);
    if (row) return row;
    throw OpenTroveError.notFound(`Listing ${idOrPublicIdOrSlug} not found`);
  }
  const [row] = await getDb()
    .select()
    .from(listings)
    .where(
      or(
        eq(listings.publicId, idOrPublicIdOrSlug.toUpperCase()),
        eq(listings.slug, idOrPublicIdOrSlug.toLowerCase()),
      ),
    )
    .limit(1);
  if (!row) {
    throw OpenTroveError.notFound(`Listing ${idOrPublicIdOrSlug} not found`);
  }
  return row;
}

export interface SerializedListingImage {
  url: string;
  altText: string | null;
  position: number;
}

/** Public seller summary embedded in the listing detail view. */
export interface SerializedListingSeller {
  id: string;
  handle: string;
  name: string;
  avatarBg: string;
  kycStatus: string;
  trustScore: number;
  rating: string;
  reviewsCount: number;
  locationCity: string | null;
  /** ISO-8601 account creation date ("member since"). */
  memberSince: string;
  /**
   * Contact phone, exposed ONLY when the seller's `maskPhone` preference is
   * false (never when hidden). `null` means "ask in chat".
   */
  contactPhone: string | null;
}

/** Full listing view with images (used by the detail endpoint). */
export async function serializeListing(listing: Listing): Promise<
  Listing & {
    images: SerializedListingImage[];
    seller: SerializedListingSeller;
    category: { slug: string; name: string; icon: string };
    location: { slug: string; name: string } | null;
    _links: { self: string };
  }
> {
  const [images, sellerRows, categoryRows, locationRows, preferenceRows] = await Promise.all([
    getDb()
      .select({
        url: listingImages.url,
        altText: listingImages.altText,
        position: listingImages.position,
      })
      .from(listingImages)
      .where(eq(listingImages.listingId, listing.id))
      .orderBy(listingImages.position),
    getDb()
      .select({
        id: user.id,
        handle: user.handle,
        name: user.name,
        avatarBg: user.avatarBg,
        kycStatus: user.kycStatus,
        trustScore: user.trustScore,
        rating: user.rating,
        reviewsCount: user.reviewsCount,
        locationCity: user.locationCity,
        phone: user.phone,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.id, listing.userId))
      .limit(1),
    getDb()
      .select({ slug: categories.slug, name: categories.name, icon: categories.icon })
      .from(categories)
      .where(eq(categories.id, listing.categoryId))
      .limit(1),
    listing.locationId
      ? getDb()
          .select({ slug: locations.slug, name: locations.name })
          .from(locations)
          .where(eq(locations.id, listing.locationId))
          .limit(1)
      : Promise.resolve([]),
    getDb()
      .select({ maskPhone: userPreferences.maskPhone })
      .from(userPreferences)
      .where(eq(userPreferences.userId, listing.userId))
      .limit(1),
  ]);
  const seller = sellerRows[0];
  if (!seller) throw OpenTroveError.notFound("Listing seller not found");
  // Phone is exposed only when the seller opted into on-listing display.
  const maskPhone = preferenceRows[0]?.maskPhone ?? true;
  const contactPhone = !maskPhone && seller.phone && seller.phone !== "" ? seller.phone : null;
  return {
    ...listing,
    images,
    seller: {
      id: seller.id,
      handle: seller.handle,
      name: seller.name,
      avatarBg: seller.avatarBg,
      kycStatus: seller.kycStatus,
      trustScore: seller.trustScore,
      rating: seller.rating,
      reviewsCount: seller.reviewsCount,
      locationCity: seller.locationCity,
      memberSince: seller.createdAt.toISOString(),
      contactPhone,
    },
    category: categoryRows[0] ?? { slug: "", name: "Uncategorized", icon: "tag" },
    location: locationRows[0] ?? null,
    _links: { self: `/api/v1/listings/${listing.publicId}` },
  };
}

/** True when the listing is publicly visible (storefront). */
export function isPubliclyVisible(listing: Pick<Listing, "status">): boolean {
  return listing.status === "approved" || listing.status === "sold";
}

/** Bumps `views_count` (fire-and-forget, detail endpoint only). */
export function recordView(listingId: string): void {
  void getDb()
    .execute(sql`update listings set views_count = views_count + 1 where id = ${listingId}`)
    .catch((error: unknown) => {
      console.error("[api/v1] failed to record view:", error);
    });
}
