/**
 * Marketplace storefront: bento hero, category rail, URL-synced filters,
 * the live listings grid, and the compare tray. The interactive view reads
 * `useSearchParams()`, so it sits behind a Suspense boundary
 * (`cacheComponents` requirement).
 */
import { Suspense } from "react";
import { MarketplaceView } from "@/components/market/marketplace-view";
import { Skeleton } from "@/components/ui/skeleton";

export default function StorefrontPage() {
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
