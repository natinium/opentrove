/**
 * `/api/v1/admin/settings`
 *
 * GET   — the platform governance singleton row (`id = "singleton"`).
 * PATCH — update governance flags (moderation mode, auto-approve, image
 *         limits, currency, ...), stamping `updatedAt`. Audited on the
 *         system stream.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, platformSettings } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { settingsUpdateBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "admin" }, async () => {
  const [row] = await getDb()
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, "singleton"))
    .limit(1);
  return ok(row ?? null);
});

export const PATCH = apiRoute({ auth: "admin", body: settingsUpdateBodySchema }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const db = getDb();

  const [updated] = await db
    .update(platformSettings)
    .set({ ...ctx.body, updatedAt: new Date() })
    .where(eq(platformSettings.id, "singleton"))
    .returning();
  if (!updated) throw OpenTroveError.notFound("Platform settings are not initialized");

  await writeAudit(db, {
    stream: "system",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "settings.updated",
    summary: `Platform settings updated (${Object.keys(ctx.body).join(", ")})`,
    targetType: "settings",
    targetId: "singleton",
    metadata: { patch: ctx.body },
  });

  return ok(updated);
});
