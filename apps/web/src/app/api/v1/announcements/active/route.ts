/**
 * `GET /api/v1/announcements` — the active storefront notice bar.
 * Reads through the `announcementsPlugin` endpoint so plugin behavior and
 * API stay in lockstep.
 */
import { ANNOUNCEMENTS_PLUGIN_ID } from "@opentrove/core";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "none" }, async (ctx) => {
  const result = await ctx.opentrove.endpoints.invoke(ANNOUNCEMENTS_PLUGIN_ID, "GET", "/current", {
    role: "user",
    actorId: null,
  });
  return ok(result.json, undefined, result.status);
});
