/**
 * Hybrid search query builder.
 *
 * Combines Postgres full-text search (`search_vector @@ websearch_to_tsquery`
 * ranked by `ts_rank`) with a `pg_trgm` fuzzy fallback
 * (`greatest(similarity, word_similarity) > 0.25`), so "Makbook" and
 * "Porche" still find their listings. Filters cover category/location
 * slugs, condition, price ranges, verified-only sellers, and dynamic
 * JSONB attributes. Pagination is cursor/keyset based across six sorts.
 */

import type { OpenTroveDatabase } from "@opentrove/db";
import { categories, type ListingCondition, listings, locations, user } from "@opentrove/db";
import { and, asc, desc, eq, gte, isNotNull, lte, or, type SQL, sql } from "drizzle-orm";

export type SearchSort =
  "relevance" | "featured" | "newest" | "price_asc" | "price_desc" | "popular";

export interface AttributeFilter {
  eq?: string | number | boolean;
  gte?: number;
  lte?: number;
}

export interface SearchInput {
  q?: string;
  categorySlug?: string;
  locationSlug?: string;
  condition?: ListingCondition;
  minPriceCents?: number;
  maxPriceCents?: number;
  /** Only listings from KYC-verified sellers. */
  verifiedOnly?: boolean;
  /** Restrict results to one seller's listings (public seller pages). */
  sellerId?: string;
  /**
   * Owner scope: return ALL statuses (pending, flagged, sold, …) for the
   * authenticated owner instead of the public approved-only feed. Route
   * handlers are responsible for only enabling this for the actor's own
   * `sellerId` — never for arbitrary sellers.
   */
  ownerScope?: "mine";
  /** Dynamic JSONB attribute filters keyed by attribute key. */
  attributes?: Record<string, AttributeFilter>;
  sort?: SearchSort;
  limit?: number;
  /** Opaque cursor from a previous page (`nextCursor`). */
  cursor?: string;
}

export interface SearchItem {
  id: string;
  publicId: string;
  slug: string;
  title: string;
  description: string;
  priceCents: number | null;
  currency: string;
  priceSuffix: string;
  condition: string;
  status: string;
  featured: boolean;
  featuredTier: string;
  isNegotiable: boolean;
  riskScore: number;
  attributes: Record<string, unknown>;
  /** Moderator note on the latest reject decision (owner feed only). */
  rejectionReason: string | null;
  viewsCount: number;
  savesCount: number;
  createdAt: Date;
  imageUrl: string | null;
  relevance?: number;
  seller: { id: string; handle: string; name: string; kycStatus: string; trustScore: number };
  category: { slug: string; name: string; icon: string };
  location: { slug: string; name: string } | null;
}

export interface SearchResult {
  items: SearchItem[];
  nextCursor: string | null;
  total: number;
}

const FUZZY_THRESHOLD = 0.25;
/** Guards JSONB numeric casts against non-numeric values. */
const NUMERIC_GUARD = "^[0-9]+(\\.[0-9]+)?$";

/** Keyset tuple: [column SQL, direction] pairs per sort, id-terminated. */
function keysetColumns(sort: SearchSort, relevance: SQL | undefined) {
  switch (sort) {
    case "relevance":
      return [
        { column: relevance ?? sql`${listings.createdAt}`, direction: "desc" as const },
        { column: sql`${listings.createdAt}`, direction: "desc" as const },
        { column: sql`${listings.id}`, direction: "desc" as const },
      ];
    case "featured":
      return [
        { column: sql`${listings.featured}`, direction: "desc" as const },
        { column: sql`${listings.createdAt}`, direction: "desc" as const },
        { column: sql`${listings.id}`, direction: "desc" as const },
      ];
    case "newest":
      return [
        { column: sql`${listings.createdAt}`, direction: "desc" as const },
        { column: sql`${listings.id}`, direction: "desc" as const },
      ];
    case "price_asc":
      return [
        { column: sql`${listings.priceCents}`, direction: "asc" as const },
        { column: sql`${listings.id}`, direction: "desc" as const },
      ];
    case "price_desc":
      return [
        { column: sql`${listings.priceCents}`, direction: "desc" as const },
        { column: sql`${listings.id}`, direction: "desc" as const },
      ];
    case "popular":
      return [
        { column: sql`${listings.viewsCount}`, direction: "desc" as const },
        { column: sql`${listings.id}`, direction: "desc" as const },
      ];
  }
}

function decodeCursor(cursor: string): unknown[] | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    return Array.isArray(parsed) ? (parsed as unknown[]) : null;
  } catch {
    return null;
  }
}

function encodeCursor(values: unknown[]): string {
  return Buffer.from(JSON.stringify(values), "utf8").toString("base64url");
}

/**
 * Builds the keyset continuation condition: strictly after the cursor
 * tuple, expressed as OR-ed row comparisons:
 * `(a < ca) OR (a = ca AND (b < cb OR (b = cb AND id < cid)))`.
 */
function buildCursorCondition(
  values: unknown[],
  columns: ReturnType<typeof keysetColumns>,
): SQL | undefined {
  if (values.length !== columns.length) {
    return undefined;
  }
  let condition: SQL | undefined;
  for (let i = 0; i < columns.length; i += 1) {
    const column = columns[i];
    const value = values[i];
    if (!column || value === undefined) {
      return undefined;
    }
    const equals: SQL[] = [];
    for (let j = 0; j < i; j += 1) {
      const prefixColumn = columns[j];
      const prefixValue = values[j];
      if (!prefixColumn || prefixValue === undefined) {
        return undefined;
      }
      equals.push(sql`${prefixColumn.column} = ${prefixValue}`);
    }
    const comparison =
      column.direction === "desc"
        ? sql`${column.column} < ${value}`
        : sql`${column.column} > ${value}`;
    // Row-comparison semantics: `(prefix equalities) AND (this comparison)`.
    const level = and(...equals, comparison);
    condition = condition === undefined ? level : or(condition, level);
  }
  return condition;
}

/** Extracts the last row's keyset tuple for the next cursor. */
function cursorTupleForSort(sort: SearchSort, last: SearchItem): Array<string | number | boolean> {
  switch (sort) {
    case "relevance":
      return [last.relevance ?? 0, last.createdAt.toISOString(), last.id];
    case "featured":
      return [last.featured, last.createdAt.toISOString(), last.id];
    case "newest":
      return [last.createdAt.toISOString(), last.id];
    case "price_asc":
      return [last.priceCents ?? 0, last.id];
    case "price_desc":
      return [last.priceCents ?? 0, last.id];
    case "popular":
      return [last.viewsCount, last.id];
  }
}

/** First gallery image per listing (correlated subquery, position 0). */
const firstImageSql = sql<string | null>`(
  select li.url from listing_images li
  where li.listing_id = ${listings.id}
  order by li.position asc
  limit 1
)`;

/** Runs the hybrid search query against the Drizzle database. */
export async function searchListings(
  db: OpenTroveDatabase,
  input: SearchInput,
): Promise<SearchResult> {
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const q = input.q?.trim();
  const sort: SearchSort = input.sort ?? (q ? "relevance" : "featured");

  const conditions: SQL[] = [];

  // Public feeds show approved listings only; the owner scope (the
  // authenticated seller's "My Listings" tab) sees every status.
  if (input.ownerScope !== "mine") {
    conditions.push(eq(listings.status, "approved"));
  }
  if (input.sellerId) {
    conditions.push(eq(listings.userId, input.sellerId));
  }

  if (q) {
    const fullText = sql`${listings.searchVector} @@ websearch_to_tsquery('english', ${q})`;
    // `word_similarity(query, text)`: query first, haystack second.
    const fuzzy = sql`greatest(
      similarity(${listings.title}, ${q}),
      word_similarity(${q}, ${listings.title})
    ) > ${FUZZY_THRESHOLD}`;
    conditions.push(or(fullText, fuzzy) as SQL);
  }
  if (input.categorySlug) {
    conditions.push(eq(categories.slug, input.categorySlug));
  }
  if (input.locationSlug) {
    conditions.push(eq(locations.slug, input.locationSlug));
  }
  if (input.condition) {
    conditions.push(eq(listings.condition, input.condition));
  }
  if (input.minPriceCents !== undefined) {
    conditions.push(gte(listings.priceCents, input.minPriceCents));
  }
  if (input.maxPriceCents !== undefined) {
    conditions.push(lte(listings.priceCents, input.maxPriceCents));
  }
  if (input.verifiedOnly) {
    conditions.push(eq(user.kycStatus, "verified"));
  }
  for (const [key, filter] of Object.entries(input.attributes ?? {})) {
    if (filter.eq !== undefined) {
      conditions.push(sql`${listings.attributes}->>${key} = ${String(filter.eq)}`);
    }
    if (filter.gte !== undefined) {
      conditions.push(
        sql`(${listings.attributes}->>${key}) ~ ${NUMERIC_GUARD} and (${listings.attributes}->>${key})::numeric >= ${filter.gte}`,
      );
    }
    if (filter.lte !== undefined) {
      conditions.push(
        sql`(${listings.attributes}->>${key}) ~ ${NUMERIC_GUARD} and (${listings.attributes}->>${key})::numeric <= ${filter.lte}`,
      );
    }
  }

  if (sort === "price_asc" || sort === "price_desc") {
    // Price sorts skip "Contact for Price" listings (no nulls keyset edge).
    conditions.push(isNotNull(listings.priceCents));
  }

  const relevance = q
    ? sql<number>`ts_rank(${listings.searchVector}, websearch_to_tsquery('english', ${q}))`
    : undefined;

  const columns = keysetColumns(sort, relevance);
  if (input.cursor) {
    const values = decodeCursor(input.cursor);
    if (values) {
      const cursorCondition = buildCursorCondition(values, columns);
      if (cursorCondition) {
        conditions.push(cursorCondition);
      }
    }
  }

  const where = and(...conditions);

  const orderBy: SQL[] = columns.map((c) =>
    c.direction === "desc" ? desc(c.column as never) : asc(c.column as never),
  );

  const rows = await db
    .select({
      id: listings.id,
      publicId: listings.publicId,
      slug: listings.slug,
      title: listings.title,
      description: listings.description,
      priceCents: listings.priceCents,
      currency: listings.currency,
      priceSuffix: listings.priceSuffix,
      condition: listings.condition,
      status: listings.status,
      featured: listings.featured,
      featuredTier: listings.featuredTier,
      isNegotiable: listings.isNegotiable,
      riskScore: listings.riskScore,
      attributes: listings.attributes,
      rejectionReason: listings.rejectionReason,
      viewsCount: listings.viewsCount,
      savesCount: listings.savesCount,
      createdAt: listings.createdAt,
      imageUrl: firstImageSql,
      ...(relevance !== undefined ? { relevance } : {}),
      sellerId: user.id,
      sellerHandle: user.handle,
      sellerName: user.name,
      sellerKyc: user.kycStatus,
      sellerTrust: user.trustScore,
      categorySlug: categories.slug,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      locationSlug: locations.slug,
      locationName: locations.name,
    })
    .from(listings)
    .innerJoin(user, eq(listings.userId, user.id))
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .where(where)
    .orderBy(...orderBy)
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  const items: SearchItem[] = page.map((row) => ({
    id: row.id,
    publicId: row.publicId,
    slug: row.slug,
    title: row.title,
    description: row.description,
    priceCents: row.priceCents,
    currency: row.currency,
    priceSuffix: row.priceSuffix,
    condition: row.condition,
    status: row.status,
    featured: row.featured,
    featuredTier: row.featuredTier,
    isNegotiable: row.isNegotiable,
    riskScore: row.riskScore,
    attributes: (row.attributes ?? {}) as Record<string, unknown>,
    rejectionReason: row.rejectionReason ?? null,
    viewsCount: row.viewsCount,
    savesCount: row.savesCount,
    createdAt: row.createdAt,
    imageUrl: row.imageUrl,
    relevance:
      row.relevance === null || row.relevance === undefined ? undefined : Number(row.relevance),
    seller: {
      id: row.sellerId,
      handle: row.sellerHandle,
      name: row.sellerName,
      kycStatus: row.sellerKyc,
      trustScore: row.sellerTrust,
    },
    category: { slug: row.categorySlug, name: row.categoryName, icon: row.categoryIcon },
    location:
      row.locationSlug && row.locationName
        ? { slug: row.locationSlug, name: row.locationName }
        : null,
  }));

  let nextCursor: string | null = null;
  const lastItem = hasMore ? items[items.length - 1] : undefined;
  if (hasMore && lastItem) {
    nextCursor = encodeCursor(cursorTupleForSort(sort, lastItem));
  }

  const totalRows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(listings)
    .innerJoin(user, eq(listings.userId, user.id))
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(locations, eq(listings.locationId, locations.id))
    .where(where);

  return {
    items,
    nextCursor,
    total: Number(totalRows[0]?.n ?? 0),
  };
}
