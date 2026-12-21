/**
 * Marketplace storefront (`/explore`): bento hero, category rail,
 * URL-synced filters, the live listings grid, and the compare tray. The
 * interactive view reads `useSearchParams()`, so it sits behind a Suspense
 * boundary (`cacheComponents` requirement).
 *
 * History: this surface lived at `/` through Phase 8; v2 (Phase 9A) moved
 * the feed here so `/` can serve the product landing page. Legacy feed
 * URLs (`/?q=…`) 308-redirect in `src/proxy.ts`.
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { MarketplaceView } from "@/components/market/marketplace-view";
import { Skeleton } from "@/components/ui/skeleton";

const SITE_URL = "https://opentrove-web.vercel.app";

export const metadata: Metadata = {
  title: {
    absolute: "Explore the marketplace — opentrove",
  },
  description:
    "Browse verified listings across electronics, vehicles, real estate, cameras, and watches with Postgres-native search, dynamic facets, and live currency conversion.",
  alternates: {
    canonical: `${SITE_URL}/explore`,
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/explore`,
    siteName: "opentrove",
    title: "Explore the marketplace — opentrove",
    description:
      "Browse verified listings across electronics, vehicles, real estate, cameras, and watches with Postgres-native search, dynamic facets, and live currency conversion.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Explore the marketplace — opentrove",
    description:
      "Browse verified listings across electronics, vehicles, real estate, cameras, and watches with Postgres-native search, dynamic facets, and live currency conversion.",
  },
  robots: { index: true, follow: true },
};

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6">
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-8 w-2/3" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
              <Skeleton key={index} className="h-64 rounded-xl" />
            ))}
          </div>
        </div>
      }
    >
      <MarketplaceView />
    </Suspense>
  );
}
