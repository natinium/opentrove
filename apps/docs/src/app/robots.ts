import type { MetadataRoute } from "next";

/** Docs robots: the portal is fully public and indexable. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: "https://opentrove-docs.vercel.app/sitemap.xml",
  };
}
