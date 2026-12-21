import { db, ensureDatabaseReady } from "@opentrove/db";
import { beforeAll, describe, expect, it } from "vitest";

import { defineOpenTroveConfig, searchListings } from "../index";

/**
 * Hybrid search integration tests against the seeded Neon `dev` branch:
 * tsvector full-text matches, pg_trgm typo fallback, JSONB attribute
 * filters, verified-only joins, price windows, sorts, and cursor
 * (keyset) pagination. Assertions are tolerant of listings concurrently
 * created by sibling integration suites.
 */
const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

integration("hybrid search (tsvector + pg_trgm + JSONB)", () => {
  beforeAll(async () => {
    await ensureDatabaseReady(db);
  });

  it("finds the seeded MacBook via tsvector full-text search", async () => {
    const result = await searchListings(db, { q: "MacBook" });
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.items.some((item) => item.publicId === "AD-4821")).toBe(true);
    const macbook = result.items.find((item) => item.publicId === "AD-4821");
    expect(macbook?.seller.handle).toBe("elena");
    expect(macbook?.category.slug).toBe("electronics");
    // 9A seeded real photo URLs; the `ad-4821` placeholder pattern only
    // applies to listings without gallery rows. Any resolved URL is valid.
    expect(macbook?.imageUrl).toMatch(/^(https?:\/\/|ad-)/);
    expect(macbook?.relevance).toBeGreaterThan(0);
  });

  it("finds the MacBook with the typo 'Makbook' via the pg_trgm fuzzy fallback", async () => {
    const result = await searchListings(db, { q: "Makbook" });
    expect(result.items.some((item) => item.publicId === "AD-4821")).toBe(true);
  });

  it("finds the Porsche with the typo 'Porche' via pg_trgm", async () => {
    const result = await searchListings(db, { q: "Porche" });
    expect(result.items.some((item) => item.publicId === "AD-4808")).toBe(true);
  });

  it("excludes non-approved listings from results", async () => {
    const result = await searchListings(db, { q: "QLED" });
    // The flagged scam Samsung QLED listing must never surface.
    expect(result.items.some((item) => item.publicId === "AD-4777")).toBe(false);
    expect(result.items.every((item) => item.status === "approved")).toBe(true);
  });

  it("filters by category slug plus JSONB select attribute", async () => {
    const result = await searchListings(db, {
      categorySlug: "vehicles",
      attributes: { transmission: { eq: "8-Speed PDK" } },
    });
    expect(result.items.some((item) => item.publicId === "AD-4808")).toBe(true);
    expect(result.items.every((item) => item.category.slug === "vehicles")).toBe(true);
    const pdk = result.items.find((item) => item.publicId === "AD-4808");
    expect(pdk?.attributes.transmission).toBe("8-Speed PDK");
  });

  it("filters by JSONB numeric range (year >= 2024)", async () => {
    const result = await searchListings(db, {
      categorySlug: "vehicles",
      attributes: { year: { gte: 2024 } },
    });
    expect(result.items.some((item) => item.publicId === "AD-4808")).toBe(true);
    expect(result.items.every((item) => Number(item.attributes.year) >= 2024)).toBe(true);
    // The 2022 Land Cruiser stays out.
    expect(result.items.some((item) => item.publicId === "AD-4803")).toBe(false);
  });

  it("filters by location slug and condition", async () => {
    const addis = await searchListings(db, { locationSlug: "addis-ababa-et" });
    expect(addis.items.length).toBeGreaterThanOrEqual(2);
    expect(addis.items.every((item) => item.location?.slug === "addis-ababa-et")).toBe(true);

    const likeNew = await searchListings(db, { condition: "like_new" });
    expect(likeNew.items.every((item) => item.condition === "like_new")).toBe(true);
    expect(likeNew.items.some((item) => item.publicId === "AD-4821")).toBe(true);
  });

  it("filters by price window (min/max cents)", async () => {
    const result = await searchListings(db, {
      minPriceCents: 100000,
      maxPriceCents: 200000,
      categorySlug: "electronics",
    });
    expect(result.items.length).toBeGreaterThanOrEqual(1);
    expect(
      result.items.every(
        (item) =>
          item.priceCents !== null && item.priceCents >= 100000 && item.priceCents <= 200000,
      ),
    ).toBe(true);
    expect(result.items.some((item) => item.publicId === "AD-4816")).toBe(true);
  });

  it("verifiedOnly excludes the pending-KYC seller's approved listing", async () => {
    const withoutFilter = await searchListings(db, { q: "Sideboard" });
    expect(withoutFilter.items.some((item) => item.publicId === "AD-4788")).toBe(true);

    const verifiedOnly = await searchListings(db, { q: "Sideboard", verifiedOnly: true });
    expect(verifiedOnly.items.some((item) => item.publicId === "AD-4788")).toBe(false);
    expect(verifiedOnly.items.every((item) => item.seller.kycStatus === "verified")).toBe(true);
  });

  it("sorts by price ascending (null prices skipped)", async () => {
    const result = await searchListings(db, { sort: "price_asc", limit: 30 });
    const prices = result.items
      .map((item) => item.priceCents)
      .filter((cents): cents is number => cents !== null);
    expect(prices.length).toBeGreaterThan(3);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(result.items.some((item) => item.priceCents === null)).toBe(false);
  });

  it("sorts by popularity with the MacBook on top", async () => {
    const result = await searchListings(db, { sort: "popular", limit: 5 });
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items[0]?.viewsCount).toBeGreaterThanOrEqual(342);
  });

  it("paginates with a keyset cursor (no overlaps, no gaps)", async () => {
    const pageOne = await searchListings(db, { sort: "newest", limit: 3 });
    expect(pageOne.nextCursor).not.toBeNull();

    const pageTwo = await searchListings(db, {
      sort: "newest",
      limit: 3,
      cursor: pageOne.nextCursor ?? undefined,
    });
    expect(pageTwo.items.length).toBeGreaterThan(0);

    const pageOneIds = new Set(pageOne.items.map((item) => item.id));
    for (const item of pageTwo.items) {
      expect(pageOneIds.has(item.id)).toBe(false);
    }
    // Keyset ordering: page two is strictly at-or-after page one's end.
    const lastPageOne = pageOne.items[pageOne.items.length - 1];
    const firstPageTwo = pageTwo.items[0];
    if (!lastPageOne || !firstPageTwo) {
      throw new Error("keyset pages unexpectedly empty");
    }
    expect(firstPageTwo.createdAt.getTime()).toBeLessThanOrEqual(lastPageOne.createdAt.getTime());
  });

  it("paginates the featured sort (featured first, newest tiebreak)", async () => {
    const pageOne = await searchListings(db, { sort: "featured", limit: 4 });
    expect(pageOne.items[0]?.featured).toBe(true);
    if (pageOne.nextCursor) {
      const pageTwo = await searchListings(db, {
        sort: "featured",
        limit: 4,
        cursor: pageOne.nextCursor,
      });
      const pageOneIds = new Set(pageOne.items.map((item) => item.id));
      for (const item of pageTwo.items) {
        expect(pageOneIds.has(item.id)).toBe(false);
      }
    }
  });

  it("rejects malformed cursors gracefully (ignores them)", async () => {
    const result = await searchListings(db, { sort: "newest", limit: 2, cursor: "!!!not-base64" });
    expect(result.items.length).toBe(2);
  });

  it("runs through the instance service wrapper end-to-end", async () => {
    const instance = defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "search test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD"],
      },
      plugins: [],
    });
    const result = await instance.services.search.run({ q: "Rolex" });
    expect(result.items.some((item) => item.publicId === "AD-4791")).toBe(true);
    const rolex = result.items.find((item) => item.publicId === "AD-4791");
    expect(rolex?.seller.kycStatus).toBe("verified");

    const categories = await instance.services.categories.list();
    expect(categories.length).toBeGreaterThanOrEqual(6);
    const vehicles = await instance.services.categories.bySlug("vehicles");
    expect(vehicles?.filterableKeys).toContain("transmission");

    const converted = instance.services.currency.convert(289900, "ETB");
    expect(converted).toBe(2899 * 128.5);
    expect(instance.services.currency.format(85000, "USD", "/mo")).toBe("$850/mo");
  });
});
