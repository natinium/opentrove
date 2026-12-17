/**
 * `/api/v1/admin/transactions`
 *
 * GET — the billing ledger (boost payments and future escrow flows),
 * filterable by tier and status, newest first, joined with the listing's
 * public id and the payer's handle.
 */
import { getDb, listings, transactions, user } from "@opentrove/db";
import { and, desc, eq, getTableColumns, type SQL, sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminTransactionsQuerySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "admin", query: adminTransactionsQuerySchema }, async (ctx) => {
  const query = ctx.query;
  const db = getDb();

  const filters: SQL[] = [];
  if (query.tier) {
    filters.push(eq(transactions.tier, query.tier));
  }
  if (query.status) {
    filters.push(eq(transactions.status, query.status));
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(transactions)
    .where(where);
  const items = await db
    .select({
      ...getTableColumns(transactions),
      listingPublicId: listings.publicId,
      userHandle: user.handle,
    })
    .from(transactions)
    .leftJoin(listings, eq(transactions.listingId, listings.id))
    .innerJoin(user, eq(transactions.userId, user.id))
    .where(where)
    .orderBy(desc(transactions.createdAt))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return ok({ items }, { total: countRow?.count ?? 0, page: query.page, pageSize: query.pageSize });
});
