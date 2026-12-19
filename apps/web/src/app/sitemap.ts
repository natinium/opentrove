import type { MetadataRoute } from "next";

/**
 * Storefront sitemap: every public, indexable route. The canonical host is
 * pinned so local/preview builds never emit localhost or preview URLs.
 */
const SITE_URL = "https://opentrove-web.vercel.app";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/brand", "/listings", "/sellers", "/auth/sign-in", "/auth/sign-up"];

  return routes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: route === "" ? 1 : route.startsWith("/auth") ? 0.4 : 0.8,
  }));
}
