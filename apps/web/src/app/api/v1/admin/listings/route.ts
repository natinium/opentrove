/**
 * `/api/v1/admin/listings`
 *
 * GET — the staff listing table: search (title/public id ILIKE), status,
 * category and location filters, risk-score range, sorting, pagination,
 * and a `format=csv` export mode that streams the same filtered result as
 * a `text/csv` attachment. Categories and locations are joined for names.
 */
import { categories, getDb, listings, locations, user } from "@opentrove/db";
import { and, asc, desc, eq, gte, ilike, isNull, lte, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { NextResponse } from "next/server";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminListingsQuerySchema } from "@/lib/api/schemas";

const CSV_COLUMNS = [
  "public_id",
  "title",
  "status",
  "category",
  "location",
  "price_cents",
  "risk_score",
  "views",
  "created_at",
] as const;

/** Escapes one CSV cell (quotes doubled, embedded separators quoted). */
function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replaceAll('"', '""')}"`;
  }
  return raw;
}

export const GET = apiRoute({ auth: "admin", query: adminListingsQuerySchema }, async (ctx) => {
  const query = ctx.query;
  const db = getDb();
  const assigneeUser = alias(user, "assignee_user");

  // Named filter map so each facet can exclude its own filter cleanly.
  const filterMap: Record<string, SQL | undefined> = {
    q: undefined,
    status: undefined,
    category: undefined,
    location: undefined,
    risk: undefined,
    assignee: undefined,
  };
  if (query.q) {
    const needle = `%${query.q}%`;
    filterMap.q = or(ilike(listings.title, needle), ilike(listings.publicId, needle)) as SQL;
  }
  if (query.status) {
    filterMap.status = eq(listings.status, query.status);
  }
  if (query.category) {
    filterMap.category = eq(categories.slug, query.category);
  }
  if (query.location) {
    filterMap.location = eq(locations.slug, query.location);
  }
  if (query.minRisk !== undefined) {
    filterMap.risk = gte(listings.riskScore, query.minRisk);
  }
  if (query.maxRisk !== undefined) {
    filterMap.risk =
      query.maxRisk !== undefined
        ? (and(
            gte(listings.riskScore, query.minRisk ?? 0),
            lte(listings.riskScore, query.maxRisk),
          ) as SQL)
        : filterMap.risk;
  }
  if (query.assignee && query.assignee !== "all") {
    // 9C-5 assignment facet: `me` resolves to the calling admin/moderator.
    filterMap.assignee =
      query.assignee === "me"
        ? (eq(listings.assignedToUserId, ctx.actor?.userId ?? "") as SQL)
        : (isNull(listings.assignedToUserId) as SQL);
  }
  const activeFilters = Object.values(filterMap).filter((value) => value !== undefined) as SQL[];
  const where = activeFilters.length > 0 ? and(...activeFilters) : undefined;
  /** `where` minus one facet's own filter (for that facet's live counts). */
  const whereExcluding = (key: string) => {
    const rest = activeFilters.filter((filter) => filter !== filterMap[key]);
    return rest.length > 0 ? and(...rest) : undefined;
  };

  const columns = {
    publicId: listings.publicId,
    title: listings.title,
    status: listings.status,
    category: categories.name,
    location: locations.name,
    priceCents: listings.priceCents,
    riskScore: listings.riskScore,
    riskReasons: listings.riskReasons,
    featured: listings.featured,
    featuredTier: listings.featuredTier,
    views: listings.viewsCount,
    createdAt: listings.createdAt,
    /** SLA clock (9C-1): set when the listing entered its current status. */
    statusChangedAt: listings.statusChangedAt,
    assignedToUserId: listings.assignedToUserId,
    assigneeHandle: assigneeUser.handle,
    sellerHandle: user.handle,
    sellerKyc: user.kycStatus,
    sellerTrust: user.trustScore,
  };

  const sortColumn = {
    createdAt: listings.createdAt,
    riskScore: listings.riskScore,
    priceCents: listings.priceCents,
    viewsCount: listings.viewsCount,
  }[query.sortBy];
  const direction = query.sortDir === "asc" ? asc(sortColumn) : desc(sortColumn);

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .leftJoin(user, eq(listings.userId, user.id))
    .where(where);

  const rows = await db
    .select(columns)
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .leftJoin(user, eq(listings.userId, user.id))
    .leftJoin(assigneeUser, eq(listings.assignedToUserId, assigneeUser.id))
    .where(where)
    .orderBy(direction, desc(listings.publicId))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  // SQL facet counts — each facet excludes its own filter so the picker
  // always shows the platform-wide distribution.
  const statusCounts = await db
    .select({ status: listings.status, count: sql<number>`count(*)::int` })
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .leftJoin(user, eq(listings.userId, user.id))
    .where(whereExcluding("status"))
    .groupBy(listings.status);
  const categoryCounts = await db
    .select({ category: categories.slug, count: sql<number>`count(*)::int` })
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .leftJoin(user, eq(listings.userId, user.id))
    .where(whereExcluding("category"))
    .groupBy(categories.slug);
  const locationCounts = await db
    .select({ location: locations.slug, count: sql<number>`count(*)::int` })
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .leftJoin(user, eq(listings.userId, user.id))
    .where(whereExcluding("location"))
    .groupBy(locations.slug);

  const toCounts = (
    rows: Array<{
      status?: string;
      category?: string | null;
      location?: string | null;
      count: number;
    }>,
  ) =>
    Object.fromEntries(
      rows.map((row) => [String(row.status ?? row.category ?? row.location), row.count]),
    );

  if (query.format === "csv") {
    const lines = [CSV_COLUMNS.join(",")];
    for (const row of rows) {
      lines.push(
        [
          row.publicId,
          row.title,
          row.status,
          row.category,
          row.location,
          row.priceCents,
          row.riskScore,
          row.views,
          row.createdAt.toISOString(),
        ]
          .map(csvCell)
          .join(","),
      );
    }
    return new NextResponse(`${lines.join("\r\n")}\r\n`, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="opentrove-listings.csv"',
      },
    });
  }

  return ok(
    {
      items: rows,
      facets: {
        status: toCounts(statusCounts),
        category: toCounts(categoryCounts),
        location: toCounts(locationCounts),
      },
    },
    { total: countRow?.count ?? 0, page: query.page, pageSize: query.pageSize },
  );
});
