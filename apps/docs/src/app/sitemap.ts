import type { MetadataRoute } from "next";

import { source } from "@/lib/source";

/**
 * Docs sitemap: the portal landing plus every page the Fumadocs loader
 * knows about — MDX guides and the generated OpenAPI operation pages.
 * The canonical host is pinned so preview builds stay canonical.
 */
const SITE_URL = "https://opentrove-docs.vercel.app";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = source.getPages().map((page) => ({
    url: `${SITE_URL}${page.url}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: page.url === "/" ? 1 : 0.7,
  }));

  return [{ url: SITE_URL, lastModified: new Date(), priority: 1 }, ...pages];
}
