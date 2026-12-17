/**
 * `/api/v1/admin/categories`
 *
 * GET  — every category with its live listing count (left join + count).
 * POST — create a category (slug, name, fees, optional attribute schema).
 *        Slug collisions are rejected before hitting the unique index.
 * Both mutations are audited on the system stream.
 */
import { OpenTroveError } from "@opentrove/core";
import { categories, getDb, listings } from "@opentrove/db";
import { asc, eq, getTableColumns, sql } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { created, ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { adminCreateCategoryBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "admin" }, async () => {
  const rows = await getDb()
    .select({
      ...getTableColumns(categories),
      listingsCount: sql<number>`count(${listings.id})::int`,
    })
    .from(categories)
    .leftJoin(listings, eq(listings.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return ok({ items: rows }, { total: rows.length });
});

export const POST = apiRoute(
  { auth: "admin", body: adminCreateCategoryBodySchema },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const db = getDb();

    const [existing] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, ctx.body.slug))
      .limit(1);
    if (existing) {
      throw OpenTroveError.validation(`Category slug "${ctx.body.slug}" already exists`);
    }

    const [category] = await db
      .insert(categories)
      .values({
        slug: ctx.body.slug,
        name: ctx.body.name,
        ...(ctx.body.description !== undefined ? { description: ctx.body.description } : {}),
        ...(ctx.body.icon !== undefined ? { icon: ctx.body.icon } : {}),
        ...(ctx.body.postFeeCents !== undefined ? { postFeeCents: ctx.body.postFeeCents } : {}),
        ...(ctx.body.featuredFeeCents !== undefined
          ? { featuredFeeCents: ctx.body.featuredFeeCents }
          : {}),
        attributeSchema: ctx.body.attributeSchema,
      })
      .returning();
    if (!category) throw new Error("Failed to create category");

    await writeAudit(db, {
      stream: "system",
      actorId: actor.userId,
      actorLabel: actor.handle,
      action: "category.created",
      summary: `Category ${category.slug} ("${category.name}") created`,
      targetType: "category",
      targetId: category.slug,
      metadata: {
        name: category.name,
        postFeeCents: category.postFeeCents,
        featuredFeeCents: category.featuredFeeCents,
        attributes: category.attributeSchema.length,
      },
    });

    return created({ category });
  },
);
