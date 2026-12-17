/**
 * `/api/v1/me/preferences`
 *
 * GET   — the actor's storefront preferences; lazily created from column
 *         defaults so the response is always a complete object.
 * PATCH — partial update of any preference field.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, userPreferences } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { updatePreferencesBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

const DEFAULT_PREFERENCES = {
  preferredCurrency: "USD",
  defaultLocation: null,
  searchRadiusKm: 25,
  compactCards: false,
  theme: "system",
  maskPhone: true,
  escrowDefault: true,
  priceAlerts: true,
} as const;

export const GET = apiRoute({ auth: "required", permission: "me:read" }, async (ctx) => {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();
  const [row] = await getDb()
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, actor.userId))
    .limit(1);
  if (row) return ok(row);
  // Lazily materialize the defaults row on first read.
  const [createdRow] = await getDb()
    .insert(userPreferences)
    .values({ userId: actor.userId, ...DEFAULT_PREFERENCES })
    .onConflictDoNothing()
    .returning();
  return ok(
    createdRow ?? {
      userId: actor.userId,
      ...DEFAULT_PREFERENCES,
      createdAt: null,
      updatedAt: null,
    },
  );
});

export const PATCH = apiRoute(
  {
    auth: "required",
    permission: "me:update",
    rateLimit: { limit: 30, windowMs: 60_000 },
    body: updatePreferencesBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const [row] = await getDb()
      .insert(userPreferences)
      .values({ userId: actor.userId, ...DEFAULT_PREFERENCES, ...ctx.body, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { ...ctx.body, updatedAt: new Date() },
      })
      .returning();
    if (!row) throw new Error("Failed to save preferences");
    return ok(row);
  },
);
