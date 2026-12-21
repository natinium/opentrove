"use client";

import { useSearchParams } from "next/navigation";
/**
 * The storefront page body: bento hero, category rail, URL-synced filter
 * toolbar, listings grid with cursor pagination, and the compare tray.
 * Filters live in the `?` query string; server state stays in TanStack
 * Query; UI-only state (view mode) stays local.
 */
import { useState } from "react";
import { CategoryRail } from "@/components/market/category-rail";
import { CompareTray } from "@/components/market/compare-tray";
import { FilterToolbar } from "@/components/market/filter-toolbar";
import { HeroBento } from "@/components/market/hero-bento";
import { ListingGrid } from "@/components/market/listing-grid";
import { useCategories, useCurrencyRates } from "@/hooks/api/catalog";
import { useListingsSearch } from "@/hooks/api/listings";
import { usePreferences } from "@/hooks/use-preferences";
import { filtersFromSearchParams } from "@/lib/search-params";

export function MarketplaceView() {
  const searchParams = useSearchParams();
  const [view, setView] = useState<"grid" | "list">("grid");
  const { currency, compactCards } = usePreferences();
  const { data: categories } = useCategories();
  const { data: rateData } = useCurrencyRates();

  const filters = filtersFromSearchParams(searchParams);
  const search = useListingsSearch(filters);
  const listings = search.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="flex flex-col gap-6 pb-16">
      <HeroBento totalListings={search.data?.pages[0]?.meta?.total} />
      <CategoryRail categories={categories} activeSlug={searchParams.get("category")} />
      <FilterToolbar
        searchParams={searchParams}
        categories={categories ?? []}
        view={view}
        onViewChange={setView}
      />
      <section aria-label="Listings" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <ListingGrid
          listings={listings}
          currency={currency}
          rates={rateData?.rates}
          compact={compactCards}
          view={view}
          isLoading={search.isPending}
          isError={search.isError}
          hasMore={Boolean(search.hasNextPage)}
          isFetchingMore={search.isFetchingNextPage}
          onLoadMore={() => search.fetchNextPage()}
          onReset={() => window.history.replaceState(null, "", "/explore")}
        />
      </section>
      <CompareTray currency={currency} rates={rateData?.rates} />
    </div>
  );
}
