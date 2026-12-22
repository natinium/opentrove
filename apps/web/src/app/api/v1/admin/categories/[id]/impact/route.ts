/**
 * `/api/v1/admin/categories/[id]/impact`
 *
 * GET — attribute-impact report for the schema builder guard: how many
 * listings of the category store `?key=` under the dynamic `attributes`
 * jsonb (`attributes ? $key`), split into total and renderable-active
 * counts. The builder surfaces this before a rename or delete.
 */
import { OpenTroveError } from "@opentrove/core";
import { categoryAttributeImpact } from "@/lib/api/admin-insights";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { categoryImpactQuerySchema } from "@/lib/api/schemas";

export const GET = apiRoute({ auth: "admin", query: categoryImpactQuerySchema }, async (ctx) => {
  const categoryId = ctx.params.id ?? "";
  if (!categoryId) throw OpenTroveError.validation("Category id is required");
  const report = await categoryAttributeImpact(categoryId, ctx.query.key);
  return ok(report);
});
