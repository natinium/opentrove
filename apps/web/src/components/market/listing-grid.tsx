"use client";

import type { SupportedCurrency } from "@opentrove/client";
/**
 * The storefront results grid: skeletons while fetching, an empty-state
 * reset card, cards (with hearts + compare), and the cursor "Load More"
 * pagination button.
 */
import { PackageOpen, RotateCcw } from "lucide-react";
import type { CardListing } from "@/components/market/listing-card";
import { ListingCard, ListingCardSkeleton } from "@/components/market/listing-card";
import { Button } from "@/components/ui/button";
import type { RateTable } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ListingGrid({
  listings,
  currency,
  rates,
  compact,
  view,
  isLoading,
  isError,
  hasMore,
  onLoadMore,
  isFetchingMore,
  onReset,
}: Readonly<{
  listings: CardListing[];
  currency: SupportedCurrency;
  rates: RateTable;
  compact: boolean;
  view: "grid" | "list";
  isLoading: boolean;
  isError?: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  isFetchingMore: boolean;
  onReset: () => void;
}>) {
  return (
    <div className="flex flex-col gap-5">
      <div
        className={cn(
          view === "grid"
            ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            : "flex flex-col gap-3",
        )}
      >
        {isLoading
          ? Array.from(
              { length: 8 },
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
              (_, index) => <ListingCardSkeleton key={index} view={view} />,
            )
          : listings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                currency={currency}
                rates={rates}
                compact={compact}
                view={view}
              />
            ))}
      </div>

      {isError ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-destructive/40 py-12 text-center">
          <p className="font-display font-semibold">Could not load listings</p>
          <p className="text-sm text-muted-foreground">
            The marketplace API is unreachable. Check your connection and retry.
          </p>
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && listings.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-16 text-center">
          <PackageOpen aria-hidden="true" className="size-10 text-muted-foreground/50" />
          <div>
            <p className="font-display font-semibold">No matches found</p>
            <p className="text-sm text-muted-foreground">
              Try broadening the price band, clearing facets, or a different search term.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={onReset}>
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Clear filters
          </Button>
        </div>
      ) : null}

      {hasMore ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={onLoadMore} disabled={isFetchingMore}>
            {isFetchingMore ? "Loading…" : "Load More"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
