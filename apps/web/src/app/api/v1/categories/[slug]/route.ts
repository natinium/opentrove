/**
 * `GET /api/v1/categories/[slug]` — one category including its dynamic
 * attribute schema (used by the ad-creation form and the plugin SDK).
 */
import { OpenTroveError } from "@opentrove/core";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "none" }, async (ctx) => {
  const slug = ctx.params.slug ?? "";
  const category = await ctx.opentrove.services.categories.bySlug(slug);
  if (!category) {
    throw OpenTroveError.notFound(`Category "${slug}" not found`);
  }
  return ok(category);
});
