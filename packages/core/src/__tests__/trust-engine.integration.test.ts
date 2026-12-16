import {
  categories,
  ensureDatabaseReady,
  getDb,
  listings,
  type OpenTroveDatabase,
} from "@opentrove/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { defineOpenTroveConfig, trustEnginePlugin, webhooksPlugin } from "../index";

/**
 * Trust engine integration tests against the Neon `dev` branch:
 * scam listings get flagged, duplicates similarity-flagged, and clean
 * listings from KYC-verified sellers get approved.
 */
const integration = describe.skipIf(!process.env.DATABASE_URL);

/** Titles created by this suite; deleted up front so reruns stay deterministic. */
const FIXTURE_TITLES = [
  "BRAND NEW MacBook M4 Ultra 90% OFF WIRE TRANSFER",
  "MacBook Pro M4 Max 48GB — Sealed",
  "iPad Pro M4 13-inch 256GB Wi-Fi Silver",
  "Bose QuietComfort Ultra Headphones",
  "Mystery Box of Electronics",
  "Custom-built RTX 5090 Gaming Rig",
];

integration("trustEnginePlugin", () => {
  const db: OpenTroveDatabase = getDb();
  beforeAll(async () => {
    await ensureDatabaseReady(db);
    // Clean fixtures from previous runs — but never the four-digit seed
    // rows that share a title (e.g. the seeded MacBook).
    await db
      .delete(listings)
      .where(
        and(inArray(listings.title, FIXTURE_TITLES), sql`${listings.publicId} ~ '^AD-[0-9]{5}$'`),
      );
  });

  async function categoryIdBySlug(slug: string): Promise<string> {
    const [row] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
    if (!row) throw new Error(`Category ${slug} missing`);
    return row.id;
  }

  it("flags the synthetic 90%-off wire-transfer scam listing", async () => {
    const instance = defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD"],
      },
      plugins: [
        trustEnginePlugin({ anomalyDropPercent: 65, duplicateSimilarity: 0.75 }),
        webhooksPlugin({ timeoutMs: 1500 }),
      ],
    });
    const electronics = await categoryIdBySlug("electronics");

    const result = await instance.services.listings.create(
      {
        title: "BRAND NEW MacBook M4 Ultra 90% OFF WIRE TRANSFER",
        description:
          "Brand new sealed MacBook M4 Ultra, 90% off retail price. Wire transfer only, no returns, no questions. WhatsApp only.",
        priceCents: 29900,
        categoryId: electronics,
        condition: "brand_new",
        attributes: { brand: "Apple" },
      },
      { sellerId: "usr_marcus_chen" },
    );

    expect(result.listing.status).toBe("flagged");
    expect(result.listing.riskScore).toBeLessThan(50);
    expect(result.listing.riskReasons.length).toBeGreaterThan(0);
    expect(result.listing.riskReasons.some((r) => r.startsWith("scam_keyword:"))).toBe(true);
  });

  it("similarity-flags a duplicate title and routes it to pending", async () => {
    const instance = defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD"],
      },
      plugins: [trustEnginePlugin({ duplicateSimilarity: 0.75 })],
    });
    const electronics = await categoryIdBySlug("electronics");

    const result = await instance.services.listings.create(
      {
        title: "MacBook Pro M4 Max 48GB — Sealed",
        description:
          "Duplicate posting of the MacBook Pro M4 Max with 48GB unified memory, sealed box, first owner.",
        priceCents: 279900,
        categoryId: electronics,
        condition: "like_new",
        attributes: { brand: "Apple", storage: "48GB Unified / 1TB SSD" },
      },
      { sellerId: "usr_dawit_bekele" },
    );

    expect(result.listing.similarityFlag).toBe(true);
    expect(result.listing.status).toBe("pending");
    expect(result.listing.riskScore).toBeGreaterThanOrEqual(50);
    expect(result.listing.riskReasons.some((r) => r.startsWith("duplicate_title:"))).toBe(true);
  });

  it("approves a legitimate listing from a KYC-verified seller", async () => {
    const instance = defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD"],
      },
      plugins: [trustEnginePlugin()],
    });
    const electronics = await categoryIdBySlug("electronics");

    const result = await instance.services.listings.create(
      {
        title: "iPad Pro M4 13-inch 256GB Wi-Fi Silver",
        description:
          "iPad Pro M4 13-inch, 256GB, Wi-Fi, silver aluminum. Used lightly for sketching, includes the original box and a brand-new Magic Keyboard folio.",
        priceCents: 109900,
        categoryId: electronics,
        condition: "like_new",
        attributes: { brand: "Apple", storage: "256GB", warranty: "AppleCare+ until 2027" },
      },
      { sellerId: "usr_soren_lindqvist" },
    );

    expect(result.listing.status).toBe("approved");
    expect(result.listing.riskScore).toBeGreaterThanOrEqual(85);
    expect(result.listing.publishedAt).not.toBeNull();
    expect(result.listing.similarityFlag).toBe(false);
  });

  it("rejects attribute payloads that fail the category schema", async () => {
    const instance = defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD"],
      },
      plugins: [trustEnginePlugin()],
    });
    const electronics = await categoryIdBySlug("electronics");

    await expect(
      instance.services.listings.create(
        {
          title: "Bose QuietComfort Ultra Headphones",
          description:
            "Bose QuietComfort Ultra in space black with the original travel case and cables, barely used.",
          priceCents: 24900,
          categoryId: electronics,
          condition: "good",
          attributes: {},
        },
        { sellerId: "usr_soren_lindqvist" },
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("rejects listings from banned sellers with FORBIDDEN", async () => {
    const instance = defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD"],
      },
      plugins: [trustEnginePlugin()],
    });
    const electronics = await categoryIdBySlug("electronics");

    await expect(
      instance.services.listings.create(
        {
          title: "Mystery Box of Electronics",
          description:
            "A mystery box full of electronics, various conditions, sold as-is with no returns.",
          priceCents: 9900,
          categoryId: electronics,
          condition: "for_parts",
          attributes: { brand: "Mixed" },
        },
        { sellerId: "usr_nova_deals_hub" },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("keeps unverified sellers in pending under risk-gated moderation", async () => {
    const instance = defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD"],
      },
      plugins: [trustEnginePlugin()],
    });
    const electronics = await categoryIdBySlug("electronics");

    const result = await instance.services.listings.create(
      {
        title: "Custom-built RTX 5090 Gaming Rig",
        description:
          "Contact-for-price custom RTX 5090 gaming rig build; parts list available on request, local pickup in Austin preferred.",
        priceCents: null,
        categoryId: electronics,
        condition: "like_new",
        attributes: { brand: "Custom" },
      },
      { sellerId: "usr_liam_oconnor" },
    );

    expect(result.listing.status).toBe("pending");
    expect(result.listing.riskScore).toBeGreaterThanOrEqual(70);
    expect(result.listing.riskReasons).toContain("seller_not_verified:kyc_pending");
  });

  it("persists trust engine decisions on the listing rows", async () => {
    const flagged = await db
      .select({
        publicId: listings.publicId,
        status: listings.status,
        riskScore: listings.riskScore,
      })
      .from(listings)
      .where(and(eq(listings.title, "BRAND NEW MacBook M4 Ultra 90% OFF WIRE TRANSFER")))
      .limit(1);
    expect(flagged[0]?.status).toBe("flagged");

    const pendingDup = await db
      .select({ similarityFlag: listings.similarityFlag })
      .from(listings)
      .where(
        and(
          eq(listings.title, "MacBook Pro M4 Max 48GB — Sealed"),
          inArray(listings.status, ["pending"]),
        ),
      )
      .limit(1);
    expect(pendingDup[0]?.similarityFlag).toBe(true);
  });
});
