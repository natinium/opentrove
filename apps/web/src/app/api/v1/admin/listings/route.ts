/**
 * `/api/v1/admin/listings`
 *
 * GET — the staff listing table: search (title/public id ILIKE), status,
 * category and location filters, risk-score range, sorting, pagination,
 * and a `format=csv` export mode that streams the same filtered result as
 * a `text/csv` attachment. Categories and locations are joined for names.
 */
import { categories, getDb, listings, locations, user } from "@opentrove/db";
import { and, asc, desc, eq, gte, ilike, lte, or, type SQL, sql } from "drizzle-orm";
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

  const filters: SQL[] = [];
  if (query.q) {
    const needle = `%${query.q}%`;
    const titleLike = ilike(listings.title, needle);
    const publicIdLike = ilike(listings.publicId, needle);
    filters.push(or(titleLike, publicIdLike) as SQL);
  }
  if (query.status) {
    filters.push(eq(listings.status, query.status));
  }
  if (query.category) {
    filters.push(eq(categories.slug, query.category));
  }
  if (query.location) {
    filters.push(eq(locations.slug, query.location));
  }
  if (query.minRisk !== undefined) {
    filters.push(gte(listings.riskScore, query.minRisk));
  }
  if (query.maxRisk !== undefined) {
    filters.push(lte(listings.riskScore, query.maxRisk));
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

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
    .where(where)
    .orderBy(direction, desc(listings.publicId))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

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
    { items: rows },
    { total: countRow?.count ?? 0, page: query.page, pageSize: query.pageSize },
  );
});
