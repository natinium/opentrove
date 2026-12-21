import { describe, expect, it } from "vitest";

import sitemap from "@/app/sitemap";

/**
 * Sitemap regression test (Phase 9A): `/` is the landing page, `/explore`
 * is the marketplace feed, and the broken v1 index entries (`/listings`,
 * `/sellers` — routes that never existed and advertised 404s) stay gone.
 */
const SITE = "https://opentrove-web.vercel.app";

describe("sitemap", () => {
  const entries = sitemap();
  const urls = entries.map((entry) => entry.url);

  it("includes the landing page at priority 1.0", () => {
    const landing = entries.find((entry) => entry.url === `${SITE}/`);
    expect(landing).toBeDefined();
    expect(landing?.priority).toBe(1);
  });

  it("includes /explore at priority 0.9 with daily crawl", () => {
    const explore = entries.find((entry) => entry.url === `${SITE}/explore`);
    expect(explore).toBeDefined();
    expect(explore?.priority).toBe(0.9);
    expect(explore?.changeFrequency).toBe("daily");
  });

  it("includes /brand and both auth pages", () => {
    expect(urls).toContain(`${SITE}/brand`);
    expect(urls).toContain(`${SITE}/auth/sign-in`);
    expect(urls).toContain(`${SITE}/auth/sign-up`);
  });

  it("does NOT advertise the removed 404 index routes", () => {
    expect(urls).not.toContain(`${SITE}/listings`);
    expect(urls).not.toContain(`${SITE}/sellers`);
  });

  it("never emits localhost or preview hosts", () => {
    for (const url of urls) {
      expect(url.startsWith("https://opentrove-web.vercel.app")).toBe(true);
    }
  });
});
