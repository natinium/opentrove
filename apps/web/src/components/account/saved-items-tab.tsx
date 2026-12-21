"use client";

import { Heart } from "lucide-react";
/**
 * Saved Items tab: the favorites feed with optimistic removal (the heart
 * already toggled it — here the trash confirms).
 */
import Link from "next/link";
import { ListingCardView } from "@/components/market/listing-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { useFavorites, useToggleFavorite } from "@/hooks/api/favorites";
import { usePreferences } from "@/hooks/use-preferences";

export function SavedItemsTab() {
  const { data: favorites, isLoading } = useFavorites();
  const { currency, compactCards } = usePreferences();
  const { data: rateData } = useCurrencyRates();
  const toggleFavorite = useToggleFavorite();

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
          <Skeleton key={index} className="h-56 rounded-xl" />
        ))}
      </div>
    );
  }

  // Filter out optimistic stubs from the toggle (they carry only an id until refetch).
  const listings = (favorites ?? [])
    .filter((favorite) => typeof favorite.listing.title === "string")
    .map((favorite) => favorite.listing);

  if (listings.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-16 text-center">
        <Heart aria-hidden="true" className="size-8 text-muted-foreground/50" />
        <p className="font-display font-semibold">Nothing saved yet</p>
        <p className="text-sm text-muted-foreground">
          Tap the heart on any listing to keep it here with price-drop alerts.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/explore">Browse marketplace</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((listing) => (
        <div key={listing.id} className="flex flex-col gap-1">
          <ListingCardView
            listing={listing}
            currency={currency}
            rates={rateData?.rates}
            compact={compactCards}
          />
          <Button
            variant="ghost"
            size="sm"
            className="self-start text-xs text-muted-foreground"
            disabled={toggleFavorite.isPending}
            onClick={() => toggleFavorite.mutate({ listingId: listing.id, adding: false })}
          >
            Remove from saved
          </Button>
        </div>
      ))}
    </div>
  );
}
