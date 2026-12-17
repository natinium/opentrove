/**
 * `/api/v1/admin/reports/[id]`
 *
 * PATCH — resolve or dismiss a community report (the id may be the report
 * uuid or its `RPT-xxxxx` public id). Stamps `resolvedBy` with the acting
 * moderator and `resolvedAt` with now; audited on the moderation stream.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, reports } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { resolveReportBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PATCH = apiRoute({ auth: "admin", body: resolveReportBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const idOrPublicId = ctx.params.id ?? "";
  const db = getDb();

  const [report] = await db
    .select()
    .from(reports)
    .where(
      UUID_RE.test(idOrPublicId)
        ? eq(reports.id, idOrPublicId)
        : eq(reports.publicId, idOrPublicId.toUpperCase()),
    )
    .limit(1);
  if (!report) throw OpenTroveError.notFound(`Report ${idOrPublicId} not found`);

  const [updated] = await db
    .update(reports)
    .set({
      status: ctx.body.status,
      resolutionNote: ctx.body.resolutionNote ?? null,
      resolvedBy: actor.userId,
      resolvedAt: new Date(),
    })
    .where(eq(reports.id, report.id))
    .returning();
  if (!updated) throw new Error("Failed to resolve report");

  await writeAudit(db, {
    stream: "moderation",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: ctx.body.status === "resolved" ? "report.resolved" : "report.dismissed",
    summary: `Report ${report.publicId} (${report.severity}) ${ctx.body.status}${ctx.body.resolutionNote ? `: ${ctx.body.resolutionNote}` : ""}`,
    targetType: "report",
    targetId: report.publicId,
    metadata: {
      from: report.status,
      to: ctx.body.status,
      severity: report.severity,
      reason: report.reason,
      note: ctx.body.resolutionNote ?? null,
    },
  });

  return ok({ report: updated });
});
