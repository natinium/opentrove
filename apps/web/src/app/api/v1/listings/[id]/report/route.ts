/**
 * `POST /api/v1/listings/[id]/report` — file a community abuse report.
 * Runs through the moderation service so `onReportSubmitted` webhooks fire.
 */
import { OpenTroveError } from "@opentrove/core";
import { requireListing } from "@/lib/api/listings";
import { created } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { reportListingBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const POST = apiRoute(
  {
    auth: "required",
    permission: "reports:submit",
    rateLimit: { limit: 5, windowMs: 60_000 },
    body: reportListingBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const listing = await requireListing(ctx.params.id ?? "");
    const report = await ctx.opentrove.services.moderation.submitReport({
      listingId: listing.id,
      reporterId: actor.userId,
      reason: ctx.body.reason,
      details: ctx.body.details ?? "",
      severity: ctx.body.severity,
    });
    return created({ report });
  },
);
