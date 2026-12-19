import { inArray, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import {
  categories,
  checkDbHealth,
  db,
  favorites,
  listings,
  type OpenTroveDatabase,
  seedOpenTrove,
  seedUuid,
  user,
} from "../index";
import { ensureDatabaseReady } from "../test-setup";

/**
 * Real-Postgres integration tests against the Neon `dev` branch
 * (skipped automatically when DATABASE_URL is absent, e.g. in CI).
 *
 * Counts are seed-scoped (by deterministic public ids / emails) instead of
 * table-wide, so sibling integration suites running in parallel workers
 * never skew the assertions.
 */
const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const SEEDED_LISTING_IDS = [
  "AD-4821",
  "AD-4816",
  "AD-4808",
  "AD-4803",
  "AD-4798",
  "AD-4795",
  "AD-4791",
  "AD-4788",
  "AD-4785",
  "AD-4782",
  "AD-4780",
  "AD-4777",
];

const SEEDED_USER_EMAILS = [
  "admin@opentrove.dev",
  "elena.vance@opentrove.dev",
  "marcus.chen@opentrove.dev",
  "soren.lindqvist@opentrove.dev",
  "dawit.bekele@opentrove.dev",
  "liam.oconnor@opentrove.dev",
  "nova@opentrove.dev",
];

async function countSeedListings(db: OpenTroveDatabase): Promise<number> {
  const rows = await db
    .select({ id: listings.id })
    .from(listings)
    .where(inArray(listings.publicId, SEEDED_LISTING_IDS));
  return rows.length;
}

async function countSeedUsers(db: OpenTroveDatabase): Promise<number> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(inArray(user.email, SEEDED_USER_EMAILS));
  return rows.length;
}

integration("Neon dev branch migration + seed", () => {
  beforeAll(async () => {
    await ensureDatabaseReady(db);
  });

  it("reports a healthy database", async () => {
    const health = await checkDbHealth(db);
    expect(health.status).toBe("healthy");
    expect(health.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("seeds the full prototype dataset (all 12 listings, 7 users, 6 categories)", async () => {
    expect(await countSeedListings(db)).toBe(12);
    expect(await countSeedUsers(db)).toBe(7);

    const seededCategories = await db
      .select({ id: categories.id })
      .from(categories)
      .where(
        inArray(categories.slug, [
          "electronics",
          "vehicles",
          "realestate",
          "cameras",
          "watches",
          "furniture",
        ]),
      );
    expect(seededCategories.length).toBe(6);

    const locationResult = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from locations`,
    );
    expect(Number(locationResult.rows[0]?.n)).toBeGreaterThanOrEqual(5);

    const reportResult = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from reports where public_id in ('RPT-902', 'RPT-899')`,
    );
    expect(Number(reportResult.rows[0]?.n)).toBe(2);

    const webhookResult = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from webhooks where public_id in ('WH-101', 'WH-102')`,
    );
    expect(Number(webhookResult.rows[0]?.n)).toBe(2);
  });

  it("is idempotent — re-running the seed changes no seed-scoped row counts", async () => {
    const listingsBefore = await countSeedListings(db);
    const usersBefore = await countSeedUsers(db);
    await seedOpenTrove(db);
    await seedOpenTrove(db);
    expect(await countSeedListings(db)).toBe(listingsBefore);
    expect(await countSeedUsers(db)).toBe(usersBefore);
  });

  it("creates the pg_trgm extension and the hybrid-search indexes", async () => {
    const ext = await db.execute<{ extname: string }>(
      sql`select extname from pg_extension where extname = 'pg_trgm'`,
    );
    expect(ext.rows).toHaveLength(1);

    const indexes = await db.execute<{ indexname: string }>(sql`
      select indexname from pg_indexes
      where tablename = 'listings' and indexname in
        ('idx_listings_search_vec', 'idx_listings_title_trgm')
    `);
    const names = indexes.rows.map((row) => row.indexname);
    expect(names).toContain("idx_listings_search_vec");
    expect(names).toContain("idx_listings_title_trgm");
  });

  it("keeps the search_vector generated column in sync with title + description", async () => {
    const result = await db.execute<{ publicId: string }>(sql`
      select public_id as "publicId" from listings
      where search_vector @@ websearch_to_tsquery('english', 'MacBook')
        and public_id = 'AD-4821'
    `);
    expect(result.rows).toHaveLength(1);
  });

  it("matches the typo 'Makbook' through the pg_trgm fuzzy fallback", async () => {
    const result = await db.execute<{ publicId: string; sim: number; wsim: number }>(sql`
      select public_id as "publicId",
             similarity(title, 'Makbook') as sim,
             word_similarity('Makbook', title) as wsim
      from listings
      where public_id = 'AD-4821'
    `);
    const row = result.rows[0];
    expect(row).toBeDefined();
    // The fuzzy fallback accepts either metric above 0.25.
    expect(Number(row?.wsim)).toBeGreaterThan(0.25);
  });

  it("matches the typo 'Porche' through pg_trgm word similarity", async () => {
    const result = await db.execute<{ publicId: string; wsim: number }>(sql`
      select public_id as "publicId", word_similarity('Porche', title) as wsim
      from listings
      where public_id = 'AD-4808'
    `);
    const row = result.rows[0];
    expect(row).toBeDefined();
    expect(Number(row?.wsim)).toBeGreaterThan(0.25);
  });

  it("filters dynamic JSONB attributes by select value and numeric range", async () => {
    const byTransmission = await db.execute<{ publicId: string }>(sql`
      select public_id as "publicId" from listings
      where status = 'approved'
        and attributes->>'transmission' = '8-Speed PDK'
    `);
    expect(byTransmission.rows.map((r) => r.publicId)).toContain("AD-4808");

    const byYear = await db.execute<{ publicId: string }>(sql`
      select public_id as "publicId" from listings
      where status = 'approved'
        and (attributes->>'year') ~ '^[0-9]+$'
        and (attributes->>'year')::numeric >= 2024
    `);
    expect(byYear.rows.map((r) => r.publicId)).toContain("AD-4808");
    expect(byYear.rows.map((r) => r.publicId)).not.toContain("AD-4803");
  });

  it("computes category medians for the trust engine", async () => {
    // Scoped to the two seeded approved electronics listings so sibling
    // suites adding electronics listings never skew the median.
    const result = await db.execute<{ median: number | null; n: number }>(sql`
      select percentile_cont(0.5) within group (order by price_cents) as median,
             count(*)::int as n
      from listings
      where public_id in ('AD-4821', 'AD-4816')
    `);
    const row = result.rows[0];
    expect(row).toBeDefined();
    expect(Number(row?.n)).toBe(2);
    expect(Number(row?.median)).toBe(202400); // midpoint of 1149 and 2899 USD
  });

  it("supports full ACID transactions with rollback", async () => {
    const before = await db.execute<{ n: number }>(sql`select count(*)::int as n from favorites`);
    try {
      await db.transaction(async (tx) => {
        await tx
          .insert(favorites)
          .values({ userId: "usr_liam_oconnor", listingId: seedUuid("listing:AD-4821") });
        throw new Error("force rollback");
      });
      expect.unreachable("transaction should have rolled back");
    } catch {
      // expected rollback
    }
    const after = await db.execute<{ n: number }>(sql`select count(*)::int as n from favorites`);
    expect(Number(after.rows[0]?.n ?? -1)).toBe(Number(before.rows[0]?.n ?? -2));
  });
});
