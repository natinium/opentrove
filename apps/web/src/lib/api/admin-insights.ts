/**
 * Admin listing insights shared by `/api/v1/admin/listings/similar`:
 * pg_trgm duplicate detection, category price context, and seller history —
 * the data behind the Risk Inspector's duplicate-cluster section.
 */
import { OpenTroveError } from "@opentrove/core";
import { categories, getDb } from "@opentrove/db";
import { eq, sql } from "drizzle-orm";
import { requireListing } from "@/lib/api/listings";

/** Duplicate-similarity floor for the /similar endpoint (pg_trgm 0–1). */
export const SIMILARITY_DEFAULT_THRESHOLD = 0.55;

/** One similar listing row with its duplicate-context enrichments. */
export interface SimilarListingMatch {
  id: string;
  publicId: string;
  title: string;
  priceCents: number;
  status: string;
  createdAt: string;
  /** pg_trgm `similarity()` 0–100 (rounded int) vs the inspected title. */
  similarity: number;
  /** True when the match is posted by the SAME seller as the inspected one. */
  sameSeller: boolean;
  sellerHandle: string | null;
  sellerKycStatus: string | null;
  /** Lifetime audit-trail rows for the match's seller (moderator activity). */
  sellerAuditCount: number;
}

/** Category price context for the inspected listing. */
export interface ListingPriceContext {
  /** Median `price_cents` across the category's active listings. */
  categoryMedianCents: number;
  /** Inspected price vs the median, in percent (-100..+inf, rounded). */
  deltaPct: number;
  /** "above" | "below" | "at" — relative to the median. */
  direction: "above" | "below" | "at";
}

/** Full report returned by `GET /api/v1/admin/listings/similar`. */
export interface ListingSimilarityReport {
  listing: {
    id: string;
    publicId: string;
    title: string;
    priceCents: number;
    status: string;
    createdAt: string;
    sellerHandle: string | null;
  };
  priceContext: ListingPriceContext | null;
  /** Top matches (similarity >= threshold, self excluded), strongest first. */
  matches: SimilarListingMatch[];
  /** `matches.length` — the duplicate cluster size. */
  clusterSize: number;
  /** The similarity floor that was applied. */
  threshold: number;
}

/**
 * Median active-listing price for the listing's category (null when the
 * category has no comparable active listings).
 */
async function categoryPriceMedian(
  categoryId: string,
  excludeListingId: string,
): Promise<number | null> {
  const rows = await getDb().execute<{ median: string | null }>(sql`
    select percentile_cont(0.5) within group (order by price_cents)::text as median
    from listings
    where category_id = ${categoryId}
      and id <> ${excludeListingId}
      and status in ('approved', 'sold')
      and price_cents is not null
  `);
  const raw = rows.rows[0]?.median;
  if (raw === null || raw === undefined) return null;
  const median = Number(raw);
  return Number.isFinite(median) ? Math.round(median) : null;
}

/**
 * Builds the similarity report for one listing: top pg_trgm matches
 * (excluding the listing itself), enriched with same-seller flags and the
 * seller's lifetime audit count, plus the category median price context.
 */
export async function listingSimilarityReport(
  idOrPublicIdOrSlug: string,
  threshold = SIMILARITY_DEFAULT_THRESHOLD,
): Promise<ListingSimilarityReport> {
  if (threshold < 0.1 || threshold > 1) {
    throw OpenTroveError.validation("threshold must be between 0.1 and 1");
  }
  const listing = await requireListing(idOrPublicIdOrSlug);

  const [sellerRow] = await getDb()
    .execute<{ handle: string | null }>(sql`
      select handle from "user" where id = ${listing.userId} limit 1
    `)
    .then((result) => result.rows);

  const matchRows = await getDb()
    .execute<{
      id: string;
      public_id: string;
      title: string;
      price_cents: number;
      status: string;
      created_at: Date;
      user_id: string;
      sim: string;
      handle: string | null;
      kyc_status: string | null;
      audit_count: number;
    }>(sql`
      select l.id, l.public_id, l.title, l.price_cents, l.status, l.created_at, l.user_id,
             similarity(l.title, ${listing.title})::text as sim,
             u.handle, u.kyc_status,
             (select count(*)::int from audit_logs a where a.actor_id = l.user_id) as audit_count
      from listings l
      left join "user" u on u.id = l.user_id
      where l.id <> ${listing.id}
        and similarity(l.title, ${listing.title}) >= ${threshold}
      order by sim desc, l.created_at desc
      limit 5
    `)
    .then((result) => result.rows);

  const medianCents = await categoryPriceMedian(listing.categoryId, listing.id);
  const priceCents = listing.priceCents ?? 0;
  const priceContext: ListingPriceContext | null =
    medianCents !== null && medianCents > 0
      ? {
          categoryMedianCents: medianCents,
          deltaPct: Math.round(((priceCents - medianCents) / medianCents) * 100),
          direction: priceCents > medianCents ? "above" : priceCents < medianCents ? "below" : "at",
        }
      : null;

  const matches: SimilarListingMatch[] = matchRows.map((row) => ({
    id: row.id,
    publicId: row.public_id,
    title: row.title,
    priceCents: row.price_cents,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    similarity: Math.round(Number(row.sim) * 100),
    sameSeller: row.user_id === listing.userId,
    sellerHandle: row.handle,
    sellerKycStatus: row.kyc_status,
    sellerAuditCount: Number(row.audit_count ?? 0),
  }));

  return {
    listing: {
      id: listing.id,
      publicId: listing.publicId,
      title: listing.title,
      priceCents,
      status: listing.status,
      createdAt: listing.createdAt.toISOString(),
      sellerHandle: sellerRow?.handle ?? null,
    },
    priceContext,
    matches,
    clusterSize: matches.length,
    threshold,
  };
}

/** 9C-6 attribute-impact report for the schema builder guard dialog. */
export interface CategoryAttributeImpact {
  categoryId: string;
  categorySlug: string;
  key: string;
  /** Listings in the category storing the key under `attributes` (any status). */
  total: number;
  /** Subset with a renderable status (approved/sold/pending/flagged). */
  active: number;
}

/**
 * Counts how many listings of a category store `key` under the dynamic
 * `attributes` jsonb (`attributes ? $key`). Powers the schema builder's
 * "N active listings currently store this attribute" confirmation before a
 * rename or delete, so editors see the data-loss blast radius up front.
 */
export async function categoryAttributeImpact(
  categoryId: string,
  key: string,
): Promise<CategoryAttributeImpact> {
  const [category] = await getDb()
    .select({ id: categories.id, slug: categories.slug })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!category) {
    throw OpenTroveError.notFound(`Category ${categoryId} not found`);
  }
  const result = await getDb().execute<{ total: number; active: number }>(sql`
    select count(*)::int as total,
           (count(*) filter (where status in ('approved', 'sold', 'pending', 'flagged')))::int as active
    from listings
    where category_id = ${category.id}
      and attributes ? ${key}
  `);
  const row = result.rows[0];
  return {
    categoryId: category.id,
    categorySlug: category.slug,
    key,
    total: Number(row?.total ?? 0),
    active: Number(row?.active ?? 0),
  };
}
