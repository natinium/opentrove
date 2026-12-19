/**
 * `/api/v1/admin/reports`
 *
 * GET — the abuse-report inbox: filter by status and severity, newest
 * first, joined with the reported listing's public id and title.
 */
import { getDb, listings, user as reporter, reports } from "@opentrove/db";
import { and, desc, eq, getTableColumns, type SQL, sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminReportsQuerySchema } from "@/lib/api/schemas";

export const GET = apiRoute({ auth: "admin", query: adminReportsQuerySchema }, async (ctx) => {
  const query = ctx.query;
  const db = getDb();

  const filters: SQL[] = [];
  if (query.status) {
    filters.push(eq(reports.status, query.status));
  }
  if (query.severity) {
    filters.push(eq(reports.severity, query.severity));
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(reports)
    .where(where);
  const items = await db
    .select({
      ...getTableColumns(reports),
      listingPublicId: listings.publicId,
      listingTitle: listings.title,
      reporterHandle: reporter.handle,
    })
    .from(reports)
    .innerJoin(listings, eq(reports.listingId, listings.id))
    .innerJoin(reporter, eq(reports.reporterId, reporter.id))
    .where(where)
    .orderBy(desc(reports.createdAt))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return ok({ items }, { total: countRow?.count ?? 0, page: query.page, pageSize: query.pageSize });
});
