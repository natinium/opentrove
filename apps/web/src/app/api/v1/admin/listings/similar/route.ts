/**
 * `/api/v1/admin/listings/similar`
 *
 * GET — duplicate-detection and price-context report for one listing:
 * top pg_trgm title matches (self excluded, similarity floor `?threshold=`,
 * default 0.55), each flagged with same-seller and the seller's lifetime
 * audit count, plus the category median price delta. Powers the Risk
 * Inspector's duplicate-cluster section and the one-click "Mark Duplicate".
 */

import { listingSimilarityReport, SIMILARITY_DEFAULT_THRESHOLD } from "@/lib/api/admin-insights";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminSimilarQuerySchema } from "@/lib/api/schemas";

export const GET = apiRoute({ auth: "admin", query: adminSimilarQuerySchema }, async (ctx) => {
  const report = await listingSimilarityReport(
    ctx.query.id,
    ctx.query.threshold ?? SIMILARITY_DEFAULT_THRESHOLD,
  );
  return ok(report);
});
