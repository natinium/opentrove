/**
 * `/api/v1/listings/[id]`
 *
 * GET    — public detail view (approved/sold listings, or any status for
 *          the owner and staff).
 * PATCH  — owner (or staff) edits: title/description/price/attributes/status.
 * DELETE — owner (or staff) removes the listing.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, type Listing, listings } from "@opentrove/db";
import { eq } from "drizzle-orm";
import {
  isPubliclyVisible,
  recordView,
  requireListing,
  serializeListing,
} from "@/lib/api/listings";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { updateListingBodySchema } from "@/lib/api/schemas";
import { requireOwnershipOrAdmin } from "@/lib/permissions";

function canSee(actor: { userId: string; role: string } | null, listing: Listing): boolean {
  if (isPubliclyVisible(listing)) return true;
  if (!actor) return false;
  if (actor.role === "admin" || actor.role === "moderator") return true;
  return actor.userId === listing.userId;
}

export const GET = apiRoute({ auth: "optional" }, async (ctx) => {
  const listing = await requireListing(ctx.params.id ?? "");
  if (!canSee(ctx.actor, listing)) {
    throw OpenTroveError.notFound(`Listing ${listing.publicId} not found`);
  }
  // View tracking is opt-in (`?trackView=true`) so crawlers and prefetches
  // never inflate `views_count`.
  if (ctx.request.nextUrl.searchParams.get("trackView") === "true") {
    recordView(listing.id);
  }
  return ok(await serializeListing(listing));
});

export const PATCH = apiRoute(
  {
    auth: "required",
    permission: "listings:update",
    rateLimit: { limit: 20, windowMs: 60_000 },
    body: updateListingBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.params.id ?? "");
    requireOwnershipOrAdmin(actor, listing.userId);

    const [updated] = await getDb()
      .update(listings)
      .set({
        ...(ctx.body.title !== undefined ? { title: ctx.body.title } : {}),
        ...(ctx.body.description !== undefined ? { description: ctx.body.description } : {}),
        ...(ctx.body.priceCents !== undefined ? { priceCents: ctx.body.priceCents } : {}),
        ...(ctx.body.locationId !== undefined ? { locationId: ctx.body.locationId } : {}),
        ...(ctx.body.isNegotiable !== undefined ? { isNegotiable: ctx.body.isNegotiable } : {}),
        ...(ctx.body.priceSuffix !== undefined ? { priceSuffix: ctx.body.priceSuffix } : {}),
        ...(ctx.body.attributes !== undefined ? { attributes: ctx.body.attributes } : {}),
        // Every seller-driven status transition (publish, pause, mark sold,
        // relist) restarts the SLA clock.
        ...(ctx.body.status !== undefined
          ? { status: ctx.body.status, statusChangedAt: new Date() }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(listings.id, listing.id))
      .returning();
    if (!updated) throw OpenTroveError.notFound("Listing disappeared during update");
    return ok({ listing: updated });
  },
);

export const DELETE = apiRoute(
  { auth: "required", permission: "listings:delete", rateLimit: { limit: 10, windowMs: 60_000 } },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.params.id ?? "");
    requireOwnershipOrAdmin(actor, listing.userId);
    await getDb().delete(listings).where(eq(listings.id, listing.id));
    return ok({ deleted: true, publicId: listing.publicId });
  },
);
