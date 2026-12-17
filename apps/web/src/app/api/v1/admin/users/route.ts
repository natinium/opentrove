/**
 * `/api/v1/admin/users`
 *
 * GET — the staff user directory: search (name/email/handle ILIKE), role,
 * KYC status, and ban filters, paginated.
 */
import { getDb, user } from "@opentrove/db";
import { and, desc, eq, ilike, or, type SQL, sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminUsersQuerySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "admin", query: adminUsersQuerySchema }, async (ctx) => {
  const query = ctx.query;
  const db = getDb();

  const filters: SQL[] = [];
  if (query.q) {
    const needle = `%${query.q}%`;
    filters.push(
      or(ilike(user.name, needle), ilike(user.email, needle), ilike(user.handle, needle)) as SQL,
    );
  }
  if (query.role) {
    filters.push(eq(user.role, query.role));
  }
  if (query.kycStatus) {
    filters.push(eq(user.kycStatus, query.kycStatus));
  }
  if (query.banned !== undefined) {
    filters.push(eq(user.banned, query.banned));
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [countRow] = await db.select({ count: sql<number>`count(*)::int` }).from(user).where(where);
  const items = await db
    .select()
    .from(user)
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return ok({ items }, { total: countRow?.count ?? 0, page: query.page, pageSize: query.pageSize });
});
