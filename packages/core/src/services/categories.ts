/**
 * Categories service: active category tree with compiled attribute
 * schemas, fees, and filterable facets for the storefront.
 */

import type { OpenTroveDatabase } from "@opentrove/db";
import { type Category, categories } from "@opentrove/db";
import { asc, eq } from "drizzle-orm";
import {
  buildCategoryAttributeSchema,
  type CompiledAttributeSchema,
} from "../validators/attributes";

export interface CategoryView {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon: string;
  parentId: string | null;
  postFeeCents: number;
  featuredFeeCents: number;
  sortOrder: number;
  attributeSchema: Category["attributeSchema"];
}

export interface CategoryWithSchema extends CategoryView {
  /** Compiled Zod v4 schema for listing submission validation. */
  compiled: CompiledAttributeSchema;
  /** Filterable attribute keys exposed as search facets. */
  filterableKeys: string[];
}

function toView(row: Category): CategoryView {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: row.icon,
    parentId: row.parentId,
    postFeeCents: row.postFeeCents,
    featuredFeeCents: row.featuredFeeCents,
    sortOrder: row.sortOrder,
    attributeSchema: row.attributeSchema,
  };
}

/** Lists active categories ordered for the storefront. */
export async function listCategories(db: OpenTroveDatabase): Promise<CategoryView[]> {
  const rows = await db
    .select()
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return rows.map(toView);
}

/** Loads one category by slug with its compiled attribute schema. */
export async function getCategoryBySlug(
  db: OpenTroveDatabase,
  slug: string,
): Promise<CategoryWithSchema | null> {
  const [row] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
  if (!row) {
    return null;
  }
  const compiled = buildCategoryAttributeSchema(row.attributeSchema);
  const filterableKeys = row.attributeSchema.filter((def) => def.filterable).map((def) => def.key);
  return { ...toView(row), compiled, filterableKeys };
}
