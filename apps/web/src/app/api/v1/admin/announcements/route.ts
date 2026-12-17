/**
 * `/api/v1/admin/announcements`
 *
 * POST — publish a storefront announcement bar through the announcements
 * plugin endpoint (`POST /publish`), which deactivates the previous
 * announcement atomically. The plugin validates `text` and `variant`
 * (its Zod schema strips any extra fields, so `isActive` is accepted but
 * the published row is always active by design).
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb } from "@opentrove/db";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { announcementBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const POST = apiRoute({ auth: "admin", body: announcementBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();

  const result = await ctx.opentrove.endpoints.invoke(
    "opentrove-announcements",
    "POST",
    "/publish",
    {
      role: "admin",
      actorId: actor.userId,
      body: {
        text: ctx.body.text,
        variant: ctx.body.variant,
        isActive: ctx.body.isActive,
      },
    },
  );

  const announcement = (result.json as { announcement?: { id?: string } | null }).announcement;
  await writeAudit(getDb(), {
    stream: "system",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "announcement.published",
    summary: `Announcement published (${ctx.body.variant}): ${ctx.body.text.slice(0, 120)}`,
    targetType: "announcement",
    targetId: announcement?.id ?? "unknown",
    metadata: { variant: ctx.body.variant, text: ctx.body.text },
  });

  return ok(result.json, undefined, result.status);
});
