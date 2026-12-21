import type { MetadataRoute } from "next";

/**
 * Storefront sitemap: every public, indexable route. The canonical host is
 * pinned so local/preview builds never emit localhost or preview URLs.
 *
 * Phase 9A: `/` is the product landing page (priority 1.0) and `/explore`
 * is the marketplace feed (priority 0.9, crawled daily). The v1 entries
 * `/listings` and `/sellers` were removed — no index routes exist for them
 * (they advertised 404s); listing detail pages are reached through `/explore`.
 */
const SITE_URL = "https://opentrove-web.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["/", "/explore", "/brand", "/auth/sign-in", "/auth/sign-up"];

  return routes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "/explore" ? "daily" : "weekly",
    priority:
      route === "/" ? 1 : route === "/explore" ? 0.9 : route.startsWith("/auth") ? 0.4 : 0.8,
  }));
}
