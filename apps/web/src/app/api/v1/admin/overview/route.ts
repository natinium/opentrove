/**
 * `/api/v1/admin/overview`
 *
 * GET — real-time aggregates for the admin dashboard: active GMV, listing
 * status breakdown, moderation queue depth, open reports, KYC coverage,
 * city liquidity, category shares, boost revenue windows (7/30/90d),
 * a 90-day daily velocity series (listings, revenue, inquiries), the risk
 * score histogram, and moderation SLA ages. All figures are computed in
 * SQL (drizzle `sql` templates), never in JS loops over unbounded result
 * sets; the bounded 90-day spine merge below stitches the grouped series.
 */
import {
  categories,
  getDb,
  listings,
  locations,
  messages,
  reports,
  transactions,
  user,
} from "@opentrove/db";
import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

/** Trailing window of the velocity series (days, oldest first). */
const VELOCITY_DAYS = 90;

/** Labels for the five fixed risk histogram buckets. */
const RISK_BUCKETS = ["0-19", "20-39", "40-59", "60-79", "80-100"] as const;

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
      gmvCents: sql<string>`coalesce(sum(${listings.priceCents}), 0)`,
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
      gmvCents: sql<string>`coalesce(sum(${listings.priceCents}), 0)`,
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

  // --- 90-day velocity series (grouped in SQL, merged on a fixed spine).
  const velocitySince = new Date(Date.now() - (VELOCITY_DAYS - 1) * 86_400_000);

  const listingDays = await db
    .select({
      day: sql<string>`to_char(${listings.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(listings)
    .where(gte(listings.createdAt, velocitySince))
    .groupBy(sql`to_char(${listings.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`);

  const revenueDays = await db
    .select({
      day: sql<string>`to_char(${transactions.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      cents: sql<string>`coalesce(sum(${transactions.amountCents}), 0)`,
    })
    .from(transactions)
    .where(and(eq(transactions.status, "paid"), gte(transactions.createdAt, velocitySince)))
    .groupBy(sql`to_char(${transactions.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`);

  const inquiryDays = await db
    .select({
      day: sql<string>`to_char(${messages.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(messages)
    .where(gte(messages.createdAt, velocitySince))
    .groupBy(sql`to_char(${messages.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`);

  const listingByDay = new Map(listingDays.map((row) => [row.day, row.count]));
  const revenueByDay = new Map(revenueDays.map((row) => [row.day, Number(row.cents)]));
  const inquiryByDay = new Map(inquiryDays.map((row) => [row.day, row.count]));
  const velocity: Array<{
    date: string;
    listings: number;
    revenueCents: number;
    inquiries: number;
  }> = [];
  for (let i = 0; i < VELOCITY_DAYS; i += 1) {
    const iso = new Date(velocitySince.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    velocity.push({
      date: iso,
      listings: listingByDay.get(iso) ?? 0,
      revenueCents: revenueByDay.get(iso) ?? 0,
      inquiries: inquiryByDay.get(iso) ?? 0,
    });
  }

  // --- Risk histogram (5 fixed buckets over every listing).
  const riskRows = await db
    .select({
      bucket: sql<number>`least(width_bucket(${listings.riskScore}, 0, 100, 5), 5)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(listings)
    .groupBy(sql`least(width_bucket(${listings.riskScore}, 0, 100, 5), 5)`);
  const riskCounts = [0, 0, 0, 0, 0];
  for (const row of riskRows) {
    // width_bucket(0) lands in bucket 1; clamp to the 1-5 range.
    const index = Math.min(Math.max(row.bucket, 1), 5) - 1;
    riskCounts[index] = (riskCounts[index] ?? 0) + row.count;
  }
  const riskDistribution = RISK_BUCKETS.map((bucket, index) => ({
    bucket,
    count: riskCounts[index] ?? 0,
  }));

  // --- Moderation SLA: queue depth plus pending/flagged ages in hours.
  const [slaRow] = await db
    .select({
      depth: sql<number>`count(*)::int`,
      avgAgeHours: sql<string>`coalesce(avg(extract(epoch from (now() - ${listings.createdAt})) / 3600), 0)`,
      oldestAgeHours: sql<string>`coalesce(max(extract(epoch from (now() - ${listings.createdAt})) / 3600), 0)`,
    })
    .from(listings)
    .where(inArray(listings.status, ["pending", "flagged"]));

  const totalUsers = kycRow?.total ?? 0;
  return ok(
    {
      activeGmvCents: Number(gmvRow?.totalCents ?? 0),
      statusBreakdown: statusRows,
      queueCount: queueRow?.count ?? 0,
      openReports: openReportsRow?.count ?? 0,
      kycVerifiedRatio: totalUsers > 0 ? (kycRow?.verified ?? 0) / totalUsers : 0,
      boostRevenue: {
        "7d": Number(boostRow?.last7d ?? 0),
        "30d": Number(boostRow?.last30d ?? 0),
        "90d": Number(boostRow?.last90d ?? 0),
      },
      velocity,
      riskDistribution,
      moderationSla: {
        depth: slaRow?.depth ?? 0,
        avgAgeHours: Math.round(Number(slaRow?.avgAgeHours ?? 0) * 10) / 10,
        oldestAgeHours: Math.round(Number(slaRow?.oldestAgeHours ?? 0) * 10) / 10,
      },
      cityLiquidity: cityLiquidity.map((row) => ({
        ...row,
        gmvCents: Number(row.gmvCents),
      })),
      categoryShares: categoryShares.map((row) => ({
        ...row,
        gmvCents: Number(row.gmvCents),
      })),
    },
    { generatedAt: new Date().toISOString() },
  );
});
