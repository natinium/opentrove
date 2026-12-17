/**
 * `GET /api/v1/categories` — active categories with counts (public).
 */

import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "none" }, async (ctx) => {
  const categories = await ctx.opentrove.services.categories.list();
  return ok(categories, { total: categories.length });
});
