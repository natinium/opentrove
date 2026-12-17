/**
 * `/api/v1/admin/audit-logs`
 *
 * GET — the append-only audit tail: filter by stream, search summaries
 * and target references (ILIKE), newest first, paginated.
 */
import { auditLogs, getDb } from "@opentrove/db";
import { and, desc, eq, ilike, or, type SQL, sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminAuditLogsQuerySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "admin", query: adminAuditLogsQuerySchema }, async (ctx) => {
  const query = ctx.query;
  const db = getDb();

  const filters: SQL[] = [];
  if (query.stream) {
    filters.push(eq(auditLogs.stream, query.stream));
  }
  if (query.q) {
    const needle = `%${query.q}%`;
    filters.push(or(ilike(auditLogs.summary, needle), ilike(auditLogs.targetId, needle)) as SQL);
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(auditLogs)
    .where(where);
  const items = await db
    .select()
    .from(auditLogs)
    .where(where)
    .orderBy(desc(auditLogs.createdAt))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return ok({ items }, { total: countRow?.count ?? 0, page: query.page, pageSize: query.pageSize });
});
