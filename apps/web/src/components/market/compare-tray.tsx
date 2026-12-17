"use client";

import type { ListingDetail, SupportedCurrency } from "@opentrove/client";
import { useQuery } from "@tanstack/react-query";
import { Columns3, X } from "lucide-react";
/**
 * Compare Tray: a sleek bottom-right drawer for up to three listings with a
 * side-by-side sheet (prices, conditions, trust, dynamic attributes).
 */
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { api } from "@/lib/api-client";
import { conditionLabel, formatPrice, type RateTable, trustLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMarketplaceUiStore } from "@/stores/marketplace-ui-store";

function useCompareListings() {
  const compareIds = useMarketplaceUiStore((state) => state.compareIds);
  return useQuery({
    queryKey: ["listings", "compare", compareIds],
    queryFn: () => Promise.all(compareIds.map((id) => api.listings.get(id))),
    enabled: compareIds.length > 0,
    staleTime: 60_000,
  });
}

export function CompareTray({
  currency,
  rates,
}: Readonly<{ currency: SupportedCurrency; rates: RateTable }>) {
  const { compareIds, toggleCompare, clearCompare } = useMarketplaceUiStore();
  const { data: listings } = useCompareListings();

  if (compareIds.length === 0) return null;

  return (
    <div className="fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full border border-border bg-card/95 py-2 pr-2 pl-4 shadow-xl backdrop-blur">
      <span className="text-xs font-medium text-muted-foreground">
        Compare <span className="text-foreground">{compareIds.length}/3</span>
      </span>
      <Sheet>
        <SheetTrigger asChild>
          <Button size="sm" className="royal-gradient h-8 border-0 text-primary-foreground">
            <Columns3 aria-hidden="true" className="size-3.5" />
            Compare
          </Button>
        </SheetTrigger>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle className="font-display">Side-by-side comparison</SheetTitle>
            <SheetDescription>
              Prices, conditions, trust, and category attributes for your picks.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-2 grid grid-cols-3 gap-3 text-xs">
            {(listings ?? []).map((listing: ListingDetail) => (
              <CompareColumn
                key={listing.id}
                listing={listing}
                currency={currency}
                rates={rates}
                onRemove={() => toggleCompare(listing.id)}
              />
            ))}
          </div>
          <Button variant="outline" size="sm" className="mt-4 w-full" onClick={clearCompare}>
            Clear comparison
          </Button>
        </SheetContent>
      </Sheet>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Clear compare tray"
        className="size-7"
        onClick={clearCompare}
      >
        <X aria-hidden="true" className="size-3.5" />
      </Button>
    </div>
  );
}

function CompareColumn({
  listing,
  currency,
  rates,
  onRemove,
}: Readonly<{
  listing: ListingDetail;
  currency: SupportedCurrency;
  rates: RateTable;
  onRemove: () => void;
}>) {
  const rows: Array<[string, string]> = [
    ["Price", formatPrice(listing.priceCents, currency, rates, listing.priceSuffix)],
    ["Condition", conditionLabel(listing.condition)],
    ["Trust", `${trustLabel(listing.seller.trustScore)} (${listing.seller.trustScore})`],
    ["Rating", `${listing.seller.rating} (${listing.seller.reviewsCount})`],
    ["Location", listing.location?.name ?? "—"],
    ["Views", String(listing.viewsCount)],
    ["Saves", String(listing.savesCount)],
  ];
  const attributes = Object.entries(listing.attributes ?? {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border/60 p-2.5">
      <div className="flex items-start justify-between gap-1">
        <Link
          href={`/listings/${listing.publicId}`}
          className="line-clamp-2 font-display text-xs font-semibold hover:text-primary"
        >
          {listing.title}
        </Link>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${listing.publicId} from compare`}
        >
          <X aria-hidden="true" className="size-3 text-muted-foreground" />
        </button>
      </div>
      <dl className="flex flex-col gap-1.5">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</dt>
            <dd className={cn("text-xs", label === "Price" && "font-bold text-primary")}>
              {value}
            </dd>
          </div>
        ))}
        {attributes.map(([key, value]) => (
          <div key={key}>
            <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">
              {key.replace(/_/g, " ")}
            </dt>
            <dd className="text-xs">{String(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
