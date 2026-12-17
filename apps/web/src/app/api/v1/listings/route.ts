/**
 * `/api/v1/listings`
 *
 * GET  — hybrid full-text + `pg_trgm` search with category/location/
 *         condition/price/verified/JSONB-attribute filters and keyset
 *         pagination (public storefront feed).
 * POST — create a listing through the full plugin pipeline (trust engine
 *         scoring, boost ledgers, webhooks). Requires an actor.
 */
import { type AttributeFilter, OpenTroveError } from "@opentrove/core";
import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { createListingBodySchema, searchListingsQuerySchema } from "@/lib/api/schemas";

function parseAttributesFilter(
  raw: string | undefined,
): Record<string, AttributeFilter> | undefined {
  if (!raw) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw OpenTroveError.validation("`attributes` must be a JSON-encoded filter map");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw OpenTroveError.validation("`attributes` must be a JSON object");
  }
  const result: Record<string, AttributeFilter> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = { eq: value };
      continue;
    }
    if (typeof value === "object" && value !== null) {
      const v = value as { eq?: unknown; gte?: unknown; lte?: unknown };
      const filter: AttributeFilter = {};
      if (typeof v.eq === "string" || typeof v.eq === "number" || typeof v.eq === "boolean") {
        filter.eq = v.eq;
      }
      if (typeof v.gte === "number") filter.gte = v.gte;
      if (typeof v.lte === "number") filter.lte = v.lte;
      result[key] = filter;
      continue;
    }
    throw OpenTroveError.validation(`Invalid attribute filter for "${key}"`);
  }
  return result;
}

export const GET = apiRoute({ auth: "optional", query: searchListingsQuerySchema }, async (ctx) => {
  const { opentrove } = ctx;
  const q = ctx.query;
  // `mine=true` switches the feed to the actor's own listings in every
  // status (profile "My Listings"); anonymous callers get a 401. A public
  // `sellerId` filter keeps the approved-only storefront feed.
  let sellerId = q.sellerId;
  let ownerScope: "mine" | undefined;
  if (q.mine) {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    sellerId = actor.userId;
    ownerScope = "mine";
  }
  const result = await opentrove.services.search.run({
    q: q.q,
    categorySlug: q.category,
    locationSlug: q.location,
    condition: q.condition,
    minPriceCents: q.minPrice,
    maxPriceCents: q.maxPrice,
    verifiedOnly: q.verifiedOnly ?? false,
    sellerId,
    ownerScope,
    attributes: parseAttributesFilter(q.attributes),
    sort: q.sort,
    limit: q.limit,
    cursor: q.cursor,
  });
  return ok(result.items, { total: result.total, nextCursor: result.nextCursor });
});

export const POST = apiRoute(
  {
    auth: "required",
    permission: "listings:create",
    rateLimit: { limit: 10, windowMs: 60_000 },
    body: createListingBodySchema,
  },
  async (ctx) => {
    const { opentrove, actor } = ctx;
    if (!actor) throw OpenTroveError.unauthorized();
    const result = await opentrove.services.listings.create(
      {
        title: ctx.body.title,
        description: ctx.body.description,
        priceCents: ctx.body.priceCents,
        categoryId: ctx.body.categoryId,
        locationId: ctx.body.locationId ?? null,
        condition: ctx.body.condition,
        currency: ctx.body.currency,
        priceSuffix: ctx.body.priceSuffix,
        isNegotiable: ctx.body.isNegotiable,
        attributes: ctx.body.attributes,
        images: ctx.body.images,
      },
      { sellerId: actor.userId },
    );
    return created({
      listing: result.listing,
      hooksRun: result.hooksRun,
      pluginPatches: result.patches,
    });
  },
);
