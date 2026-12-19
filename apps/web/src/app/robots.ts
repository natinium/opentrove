import type { MetadataRoute } from "next";

/** Production robots: index the storefront, keep private surfaces out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin", "/admin/", "/settings", "/dashboard", "/profile", "/post"],
      },
    ],
    sitemap: "https://opentrove-web.vercel.app/sitemap.xml",
  };
}
