"use client";

import type { AttributeFilter } from "@opentrove/core";
/**
 * The storefront page body: bento hero, category rail, URL-synced filter
 * toolbar, listings grid with cursor pagination, and the compare tray.
 * Filters ride strict nuqs URL state (`lib/explore-url-state.ts`); server
 * state stays in TanStack Query; UI-only state (view mode) stays local.
 */
import { useMemo, useState } from "react";
import { CategoryRail } from "@/components/market/category-rail";
import { CompareTray } from "@/components/market/compare-tray";
import { FilterToolbar } from "@/components/market/filter-toolbar";
import { HeroBento } from "@/components/market/hero-bento";
import { ListingGrid } from "@/components/market/listing-grid";
import { useCategories, useCurrencyRates } from "@/hooks/api/catalog";
import { useListingsSearch } from "@/hooks/api/listings";
import { usePreferences } from "@/hooks/use-preferences";
import { useExploreFilters } from "@/lib/explore-url-state";

export function MarketplaceView() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const { currency, compactCards } = usePreferences();
  const { data: categories } = useCategories();
  const { data: rateData } = useCurrencyRates();
  const { filters: urlFilters, attributes, setFilters, setAttr, reset } = useExploreFilters();

  // URL-unit (dollars) -> API-unit (cents) conversion happens here.
  const filters = useMemo(() => {
    const apiAttributes: Record<string, AttributeFilter> = {};
    for (const [key, value] of Object.entries(attributes.eq)) {
      apiAttributes[key] = { eq: value };
    }
    for (const [key, value] of Object.entries(attributes.min)) {
      apiAttributes[key] = { ...apiAttributes[key], gte: value };
    }
    for (const [key, value] of Object.entries(attributes.max)) {
      apiAttributes[key] = { ...apiAttributes[key], lte: value };
    }
    return {
      q: urlFilters.q || undefined,
      category: urlFilters.category ?? undefined,
      location: urlFilters.location ?? undefined,
      condition: urlFilters.condition ?? undefined,
      minPrice: urlFilters.minPrice === null ? undefined : Math.round(urlFilters.minPrice * 100),
      maxPrice: urlFilters.maxPrice === null ? undefined : Math.round(urlFilters.maxPrice * 100),
      verifiedOnly: urlFilters.verifiedOnly === true ? true : undefined,
      attributes: Object.keys(apiAttributes).length > 0 ? apiAttributes : undefined,
      sort: urlFilters.sort ?? undefined,
      limit: 12,
    };
  }, [urlFilters, attributes]);
  const search = useListingsSearch(filters);
  const listings = search.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="flex flex-col gap-6 pb-16">
      <HeroBento totalListings={search.data?.pages[0]?.meta?.total} />
      <CategoryRail categories={categories} activeSlug={urlFilters.category} />
      <FilterToolbar
        filters={urlFilters}
        attributes={attributes}
        setFilters={setFilters}
        setAttr={setAttr}
        onReset={reset}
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
          onReset={reset}
        />
      </section>
      <CompareTray currency={currency} rates={rateData?.rates} />
    </div>
  );
}
