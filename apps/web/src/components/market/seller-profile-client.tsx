"use client";

import type { ListingSearchItem } from "@opentrove/client";
/**
 * Seller profile body: trust header composed from the seller's listing
 * feed (the public summary travels with each item) plus their approved
 * listings grid.
 */
import { ArrowLeft, BadgeCheck } from "lucide-react";
import { ListingCard, ListingCardSkeleton } from "@/components/market/listing-card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { useSellerListings } from "@/hooks/api/listings";
import { usePreferences } from "@/hooks/use-preferences";
import { initials, trustLabel } from "@/lib/format";

export function SellerProfileClient({ sellerId }: Readonly<{ sellerId: string }>) {
  const { data: listings, isLoading } = useSellerListings(sellerId);
  const { currency, compactCards } = usePreferences();
  const { data: rateData } = useCurrencyRates();

  const first = listings?.[0];
  const seller = (first as ListingSearchItem | undefined)?.seller;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 self-start text-muted-foreground">
        <a href="/explore">
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          Back to marketplace
        </a>
      </Button>

      {/* Trust header */}
      <div className="nebula-gradient nebula-stars flex flex-col gap-4 rounded-2xl border border-border/40 p-6 sm:flex-row sm:items-center md:p-8">
        {seller ? (
          <>
            <Avatar className="size-16 border border-white/20">
              <AvatarFallback
                className={`${sellerAvatarBg(seller)} font-display text-lg font-bold text-white`}
              >
                {initials(seller.name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-col gap-1">
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
                {seller.name}
                {seller.kycStatus === "verified" ? (
                  <BadgeCheck aria-label="KYC verified" className="size-5 text-emerald-400" />
                ) : null}
              </h1>
              <p className="text-xs text-white/60">@{seller.handle}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/80">
                <Badge variant="outline" className="border-white/20 bg-white/5 text-white">
                  Trust {seller.trustScore}% — {trustLabel(seller.trustScore)}
                </Badge>
                <span>
                  {listings?.length ?? 0} active listing{(listings?.length ?? 0) === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          </>
        ) : isLoading ? (
          <p className="text-sm text-white/60">Loading seller profile…</p>
        ) : (
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl font-bold text-white">Seller</h1>
            <p className="text-xs text-white/60">This seller has no active listings right now.</p>
          </div>
        )}
      </div>

      {/* Listings grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
            <ListingCardSkeleton key={index} />
          ))}
        </div>
      ) : listings && listings.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listings.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              currency={currency}
              rates={rateData?.rates}
              compact={compactCards}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          No active listings from this seller.
        </p>
      )}
    </div>
  );
}

function sellerAvatarBg(seller: { name: string }): string {
  const palette = ["bg-[#4F46E5]", "bg-[#7548D2]", "bg-[#261598]", "bg-[#010094]", "bg-[#1A1652]"];
  let hash = 0;
  for (const char of seller.name) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return palette[hash % palette.length] ?? "bg-[#4F46E5]";
}
