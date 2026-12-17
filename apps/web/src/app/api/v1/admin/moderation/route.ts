/**
 * `/api/v1/admin/moderation`
 *
 * GET — the moderation work queue: pending listings first (then flagged),
 * newest first, each with its image count, category, and the seller's
 * handle / KYC status. Queried directly instead of
 * `services.moderation.openQueue` because that helper returns bare
 * listing rows ordered by risk score only — no pending-first ordering,
 * image counts, or seller context.
 */
import { categories, getDb, listingImages, listings, user } from "@opentrove/db";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

const QUEUE_LIMIT = 50;

export const GET = apiRoute({ auth: "admin" }, async () => {
  const db = getDb();

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(listings)
    .where(inArray(listings.status, ["pending", "flagged"]));

  const items = await db
    .select({
      id: listings.id,
      publicId: listings.publicId,
      title: listings.title,
      status: listings.status,
      priceCents: listings.priceCents,
      currency: listings.currency,
      riskScore: listings.riskScore,
      riskReasons: listings.riskReasons,
      featured: listings.featured,
      createdAt: listings.createdAt,
      category: categories.name,
      imagesCount: sql<number>`(select count(*)::int from ${listingImages} where ${listingImages.listingId} = ${listings.id})`,
      seller: {
        handle: user.handle,
        kycStatus: user.kycStatus,
        trustScore: user.trustScore,
      },
    })
    .from(listings)
    .innerJoin(user, eq(listings.userId, user.id))
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .where(inArray(listings.status, ["pending", "flagged"]))
    // Pending before flagged, then newest first.
    .orderBy(
      sql`case when ${listings.status} = 'pending' then 0 else 1 end`,
      desc(listings.createdAt),
    )
    .limit(QUEUE_LIMIT);

  return ok({ items }, { total: countRow?.count ?? 0 });
});
