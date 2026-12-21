/**
 * Proxy redirect unit tests (Phase 9A route split): legacy storefront feed
 * URLs on `/` must 308-redirect to `/explore` with the query preserved,
 * while bare `/` and marketing params pass through untouched.
 *
 * Runs in the node environment — NextRequest needs the undici Web APIs.
 * @vitest-environment node
 */
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "@/proxy";

function request(pathWithQuery: string): NextRequest {
  return new NextRequest(`https://opentrove-web.vercel.app${pathWithQuery}`);
}

describe("proxy legacy-feed redirects", () => {
  it("308-redirects /?q=… to /explore?q=…", () => {
    const response = proxy(request("/?q=Makbook"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://opentrove-web.vercel.app/explore?q=Makbook",
    );
  });

  it("308-redirects /?category=… preserving the key", () => {
    const response = proxy(request("/?category=vehicles"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toContain("/explore?category=vehicles");
  });

  it("308-redirects dynamic attr_* facet URLs", () => {
    const response = proxy(request("/?attr_year=2024&attr_price_min=100"));
    expect(response.status).toBe(308);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/explore?");
    expect(location).toContain("attr_year=2024");
    expect(location).toContain("attr_price_min=100");
  });

  it("308-redirects every legacy feed key", () => {
    const keys = [
      "q=x",
      "category=electronics",
      "location=addis-ababa-et",
      "condition=like_new",
      "minPrice=100",
      "maxPrice=900",
      "verifiedOnly=true",
      "sort=newest",
      "cursor=abc",
    ];
    for (const key of keys) {
      const response = proxy(request(`/?${key}`));
      expect(response.status, `key ${key}`).toBe(308);
      expect(response.headers.get("location"), `key ${key}`).toContain("/explore");
    }
  });

  it("passes bare / through to the landing page", () => {
    const response = proxy(request("/"));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("passes marketing params (utm_*, ref) through to the landing page", () => {
    for (const query of ["?utm_source=hn", "?ref=producthunt", "?utm_source=x&utm_medium=y"]) {
      const response = proxy(request(`/${query}`));
      expect(response.status, `query ${query}`).toBe(200);
      expect(response.headers.get("location"), `query ${query}`).toBeNull();
    }
  });

  it("does not redirect /explore itself", () => {
    const response = proxy(request("/explore?q=Makbook"));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("still protects authenticated areas without a session cookie", () => {
    const response = proxy(request("/admin"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location") ?? "").toContain("/auth/sign-in?next=%2Fadmin");
  });
});
