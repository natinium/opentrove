/**
 * Listing helpers shared by `/api/v1/listings*` routes: id resolution
 * (uuid, `AD-XXXXX` public id, or slug), and response serialization.
 */

import { OpenTroveError } from "@opentrove/core";
import type { Listing } from "@opentrove/db";
import { getDb, listingImages, listings } from "@opentrove/db";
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

/** Full listing view with images (used by the detail endpoint). */
export async function serializeListing(listing: Listing): Promise<
  Listing & {
    images: SerializedListingImage[];
    _links: { self: string };
  }
> {
  const images = await getDb()
    .select({
      url: listingImages.url,
      altText: listingImages.altText,
      position: listingImages.position,
    })
    .from(listingImages)
    .where(eq(listingImages.listingId, listing.id))
    .orderBy(listingImages.position);
  return {
    ...listing,
    images,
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
