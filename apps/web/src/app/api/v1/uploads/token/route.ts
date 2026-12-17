/**
 * `/api/v1/uploads/token`
 *
 * POST — issue a short-lived, scoped client upload token for listing
 * images. Requires an authenticated, non-banned actor. Enforces the MIME
 * allowlist (jpeg/png/webp), the 4 MB per-file cap, and — when a target
 * listing is supplied — the platform's `maxImagesPerListing` gallery cap.
 * The token is scoped to the actor's own `listings/<userId>/` key prefix.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, listingImages, platformSettings } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { requireListing } from "@/lib/api/listings";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { UPLOAD_CONTENT_TYPES, UPLOAD_MAX_BYTES, uploadTokenBodySchema } from "@/lib/api/schemas";
import { requireOwnershipOrAdmin } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const POST = apiRoute(
  {
    auth: "required",
    permission: "uploads:create",
    rateLimit: { limit: 20, windowMs: 60_000 },
    body: uploadTokenBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();

    let maxImages = 6;
    const [settings] = await getDb().select().from(platformSettings).limit(1);
    if (settings?.maxImagesPerListing) {
      maxImages = settings.maxImagesPerListing;
    }

    if (ctx.body.listingId) {
      const listing = await requireListing(ctx.body.listingId);
      requireOwnershipOrAdmin(actor, listing.userId);
      const images = await getDb()
        .select({ id: listingImages.id })
        .from(listingImages)
        .where(eq(listingImages.listingId, listing.id));
      if (images.length >= maxImages) {
        throw OpenTroveError.validation(
          `Listing ${listing.publicId} already has the maximum of ${maxImages} images`,
          { maxImagesPerListing: maxImages },
        );
      }
    }

    const { token } = await ctx.opentrove.storage.createClientToken({
      keyPrefix: `listings/${actor.userId}`,
      allowedContentTypes: [...UPLOAD_CONTENT_TYPES],
      maximumSizeInBytes: UPLOAD_MAX_BYTES,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    return ok({
      token,
      keyPrefix: `listings/${actor.userId}/`,
      constraints: {
        allowedContentTypes: [...UPLOAD_CONTENT_TYPES],
        maximumSizeInBytes: UPLOAD_MAX_BYTES,
        maxImagesPerListing: maxImages,
      },
    });
  },
);
