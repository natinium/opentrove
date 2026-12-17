/**
 * `/api/v1/admin/categories/[id]`
 *
 * PATCH — update a category (uuid) by name, description, icon, fees,
 * active flag, or full attribute schema replacement. Audited on the
 * system stream.
 */
import { OpenTroveError } from "@opentrove/core";
import { categories, getDb } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminUpdateCategoryBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const PATCH = apiRoute(
  { auth: "admin", body: adminUpdateCategoryBodySchema },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const categoryId = ctx.params.id ?? "";
    const db = getDb();

    const [updated] = await db
      .update(categories)
      .set({
        ...(ctx.body.name !== undefined ? { name: ctx.body.name } : {}),
        ...(ctx.body.description !== undefined ? { description: ctx.body.description } : {}),
        ...(ctx.body.icon !== undefined ? { icon: ctx.body.icon } : {}),
        ...(ctx.body.postFeeCents !== undefined ? { postFeeCents: ctx.body.postFeeCents } : {}),
        ...(ctx.body.featuredFeeCents !== undefined
          ? { featuredFeeCents: ctx.body.featuredFeeCents }
          : {}),
        ...(ctx.body.isActive !== undefined ? { isActive: ctx.body.isActive } : {}),
        ...(ctx.body.attributeSchema !== undefined
          ? { attributeSchema: ctx.body.attributeSchema }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(categories.id, categoryId))
      .returning();
    if (!updated) throw OpenTroveError.notFound(`Category ${categoryId} not found`);

    await writeAudit(db, {
      stream: "system",
      actorId: actor.userId,
      actorLabel: actor.handle,
      action: "category.updated",
      summary: `Category ${updated.slug} updated (${Object.keys(ctx.body).join(", ")})`,
      targetType: "category",
      targetId: updated.slug,
      metadata: { patch: ctx.body },
    });

    return ok({ category: updated });
  },
);
