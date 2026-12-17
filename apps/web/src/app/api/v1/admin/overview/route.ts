/**
 * `/api/v1/admin/overview`
 *
 * GET — real-time aggregates for the admin dashboard: active GMV, listing
 * status breakdown, moderation queue depth, open reports, KYC coverage,
 * city liquidity, category shares, and boost revenue windows (7/30/90d).
 * All figures are computed in SQL (drizzle `sql` templates), never in JS
 * loops over unbounded result sets.
 */
import { categories, getDb, listings, locations, reports, transactions, user } from "@opentrove/db";
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "admin" }, async () => {
  const db = getDb();

  const [gmvRow] = await db
    .select({ totalCents: sql<string>`coalesce(sum(${listings.priceCents}), 0)` })
    .from(listings)
    .where(and(inArray(listings.status, ["approved", "sold"]), isNotNull(listings.priceCents)));

  const statusRows = await db
    .select({ status: listings.status, count: sql<number>`count(*)::int` })
    .from(listings)
    .groupBy(listings.status)
    .orderBy(desc(sql`count(*)`));

  const [queueRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(listings)
    .where(inArray(listings.status, ["pending", "flagged"]));

  const [openReportsRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(reports)
    .where(eq(reports.status, "open"));

  const [kycRow] = await db
    .select({
      total: sql<number>`count(*)::int`,
      verified: sql<number>`(count(*) filter (where ${user.kycStatus} = 'verified'))::int`,
    })
    .from(user);

  const cityLiquidity = await db
    .select({
      name: locations.name,
      slug: locations.slug,
      count: sql<number>`count(*)::int`,
    })
    .from(listings)
    .innerJoin(locations, eq(listings.locationId, locations.id))
    .where(inArray(listings.status, ["approved", "sold"]))
    .groupBy(locations.id, locations.name, locations.slug)
    .orderBy(desc(sql`count(*)`), locations.name)
    .limit(10);

  const categoryShares = await db
    .select({
      slug: categories.slug,
      name: categories.name,
      count: sql<number>`count(*)::int`,
    })
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .groupBy(categories.id, categories.slug, categories.name)
    .orderBy(desc(sql`count(*)`), categories.name);

  const [boostRow] = await db
    .select({
      last7d: sql<string>`coalesce(sum(${transactions.amountCents}) filter (where ${transactions.createdAt} >= now() - interval '7 days'), 0)`,
      last30d: sql<string>`coalesce(sum(${transactions.amountCents}) filter (where ${transactions.createdAt} >= now() - interval '30 days'), 0)`,
      last90d: sql<string>`coalesce(sum(${transactions.amountCents}) filter (where ${transactions.createdAt} >= now() - interval '90 days'), 0)`,
    })
    .from(transactions)
    .where(eq(transactions.status, "paid"));

  const totalUsers = kycRow?.total ?? 0;
  return ok(
    {
      activeGmvCents: Number(gmvRow?.totalCents ?? 0),
      statusBreakdown: statusRows,
      queueCount: queueRow?.count ?? 0,
      openReports: openReportsRow?.count ?? 0,
      kycVerifiedRatio: totalUsers > 0 ? (kycRow?.verified ?? 0) / totalUsers : 0,
      cityLiquidity,
      categoryShares,
      boostRevenue: {
        "7d": Number(boostRow?.last7d ?? 0),
        "30d": Number(boostRow?.last30d ?? 0),
        "90d": Number(boostRow?.last90d ?? 0),
      },
    },
    { generatedAt: new Date().toISOString() },
  );
});
