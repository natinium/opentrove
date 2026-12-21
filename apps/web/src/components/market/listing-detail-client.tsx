"use client";

import { SearchX } from "lucide-react";
/**
 * Client composition for the listing detail page: resolves the listing
 * (uuid / publicId / slug), the category attribute schema, the user's
 * display currency, and the live rate table.
 */
import Link from "next/link";
import { ListingDetailSkeleton, ListingDetailView } from "@/components/market/listing-detail-view";
import { Button } from "@/components/ui/button";
import { useCategories, useCurrencyRates } from "@/hooks/api/catalog";
import { useListing } from "@/hooks/api/listings";
import { usePreferences } from "@/hooks/use-preferences";

export function ListingDetailClient({ id }: Readonly<{ id: string }>) {
  const { data: listing, isError, isLoading } = useListing(id);
  const { data: categories } = useCategories();
  const { data: rateData } = useCurrencyRates();
  const { currency } = usePreferences();

  if (isLoading) return <ListingDetailSkeleton />;

  if (isError || !listing) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 px-4 py-24 text-center sm:px-6">
        <SearchX aria-hidden="true" className="size-10 text-muted-foreground/50" />
        <h1 className="font-display text-xl font-semibold">Listing not found</h1>
        <p className="text-sm text-muted-foreground">
          It may have been removed or is still pending moderation.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link href="/explore">Back to marketplace</Link>
        </Button>
      </div>
    );
  }

  const category = categories?.find((entry) => entry.slug === listing.category.slug);

  return (
    <ListingDetailView
      listing={listing}
      category={category}
      currency={currency}
      rates={rateData?.rates}
    />
  );
}
