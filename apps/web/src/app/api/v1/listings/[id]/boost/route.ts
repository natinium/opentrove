/**
 * `POST /api/v1/listings/[id]/boost` — upgrade an owned listing to a paid
 * featured tier. The `featuredBoostsPlugin` endpoint (ACID: listing update +
 * billing ledger + `onBoostPaid` webhooks) does the heavy lifting.
 */
import { FEATURED_BOOSTS_PLUGIN_ID, OpenTroveError } from "@opentrove/core";
import { requireListing } from "@/lib/api/listings";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { boostListingBodySchema } from "@/lib/api/schemas";
import { requireOwnershipOrAdmin } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const POST = apiRoute(
  {
    auth: "required",
    permission: "listings:boost",
    rateLimit: { limit: 5, windowMs: 60_000 },
    body: boostListingBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.params.id ?? "");
    requireOwnershipOrAdmin(actor, listing.userId);

    const role = actor.role === "admin" || actor.role === "moderator" ? "admin" : "user";
    const result = await ctx.opentrove.endpoints.invoke(
      FEATURED_BOOSTS_PLUGIN_ID,
      "POST",
      "/boost",
      { body: { listingId: listing.id, tier: ctx.body.tier }, role, actorId: actor.userId },
    );
    return ok(result.json, undefined, result.status);
  },
);
