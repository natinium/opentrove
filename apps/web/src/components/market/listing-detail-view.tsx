"use client";

import type {
  CategoryItem,
  ListingDetail as ListingDetailType,
  SupportedCurrency,
} from "@opentrove/client";
import {
  BadgeCheck,
  Eye,
  HandCoins,
  Heart,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
} from "lucide-react";
/**
 * Listing detail: multi-image gallery with interactive lightbox, dynamic
 * specifications grid, safe-trade tip, privacy-aware reveal phone, make
 * offer, report dialog, seller trust card, and the live chat panel.
 */
import { useState } from "react";
import { ChatPanel } from "@/components/market/chat-panel";
import { ReportDialog } from "@/components/market/report-dialog";
import { SellerTrustCard } from "@/components/market/seller-trust-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useFavoriteIds, useToggleFavorite } from "@/hooks/api/favorites";
import { useSession } from "@/hooks/use-session";
import { categoryIcon } from "@/lib/category-icons";
import { conditionLabel, formatPrice, type RateTable } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMarketplaceUiStore } from "@/stores/marketplace-ui-store";

export function ListingDetailView({
  listing,
  category,
  currency,
  rates,
}: Readonly<{
  listing: ListingDetailType;
  category: CategoryItem | undefined;
  currency: SupportedCurrency;
  rates: RateTable;
}>) {
  const { isAuthenticated } = useSession();
  const favoriteIds = useFavoriteIds();
  const toggleFavorite = useToggleFavorite();
  const openLightbox = useMarketplaceUiStore((state) => state.openLightbox);
  const [phoneRevealed, setPhoneRevealed] = useState(false);
  const [offerDraft, setOfferDraft] = useState<string | undefined>(undefined);

  const Icon = categoryIcon(listing.category.icon);
  const urls = listing.images.map((image) => image.url);
  const price = formatPrice(listing.priceCents, currency, rates, listing.priceSuffix);
  const specs = (category?.attributeSchema ?? []).filter(
    (def) => listing.attributes?.[def.key] !== undefined && listing.attributes[def.key] !== null,
  );

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-3">
      {/* Main column */}
      <div className="flex flex-col gap-5 lg:col-span-2">
        {/* Gallery */}
        <div className="grid gap-2">
          <button
            type="button"
            aria-label="Open image viewer"
            className="group aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border/70"
            onClick={() => urls.length > 0 && openLightbox(urls, 0)}
          >
            {urls.length > 0 ? (
              // biome-ignore lint/performance/noImgElement: gallery art is user-hosted on blob storage
              <img
                src={urls[0]}
                alt={listing.title}
                className="h-full w-full object-cover transition-transform group-hover:scale-[1.01]"
              />
            ) : (
              <div className="nebula-gradient nebula-stars flex h-full w-full items-center justify-center">
                <Icon className="size-16 text-white/60" />
              </div>
            )}
          </button>
          {urls.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {urls.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  aria-label={`Open image ${index + 1}`}
                  className="relative size-20 shrink-0 overflow-hidden rounded-lg border border-border/70"
                  onClick={() => openLightbox(urls, index)}
                >
                  {/* biome-ignore lint/performance/noImgElement: gallery thumbnails */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Title block */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Badge variant="outline" className="gap-1">
              <Package aria-hidden="true" className="size-3" />
              {listing.category.name}
            </Badge>
            <Badge variant="outline">{conditionLabel(listing.condition)}</Badge>
            {listing.status === "sold" ? <Badge variant="secondary">Sold</Badge> : null}
            <span className="font-mono">{listing.publicId}</span>
            <span className="ml-auto flex items-center gap-1">
              <Eye aria-hidden="true" className="size-3.5" />
              {listing.viewsCount} views
            </span>
            <span className="flex items-center gap-1">
              <Heart aria-hidden="true" className="size-3.5" />
              {listing.savesCount} saves
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
            {listing.title}
          </h1>
          <p
            data-testid="listing-detail-price"
            className="font-display text-3xl font-bold text-primary"
          >
            {price}
            {listing.isNegotiable ? (
              <span className="ml-2 align-middle text-sm font-medium text-muted-foreground">
                Or best offer
              </span>
            ) : null}
          </p>
          {listing.location ? (
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin aria-hidden="true" className="size-3.5" />
              {listing.location.name}
              {listing.seller.locationCity ? ` — ${listing.seller.locationCity}` : ""}
            </p>
          ) : null}
        </div>

        <Separator />

        {/* Description */}
        <section aria-label="Description">
          <h2 className="font-display mb-2 text-lg font-semibold">Description</h2>
          <p className="text-sm leading-relaxed whitespace-pre-line text-foreground/90">
            {listing.description}
          </p>
        </section>

        {/* Dynamic specifications */}
        {specs.length > 0 ? (
          <section aria-label="Specifications">
            <h2 className="font-display mb-2 text-lg font-semibold">Specifications</h2>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {specs.map((def) => (
                <div key={def.key} className="rounded-lg border border-border/60 bg-card p-2.5">
                  <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">
                    {def.label}
                  </dt>
                  <dd className="truncate text-sm font-medium">
                    {String(listing.attributes[def.key])}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {/* Safe trade tip */}
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-500" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-emerald-600 dark:text-emerald-400">Safe Trade Tip</p>
            <p className="text-muted-foreground">
              Meet in a public place, inspect the item before paying, and prefer escrow-protected
              deals. Never wire funds in advance.
            </p>
          </div>
        </div>
      </div>

      {/* Sidebar column */}
      <div className="flex flex-col gap-4">
        <SellerTrustCard seller={listing.seller} />

        {/* Contact card */}
        <Card>
          <CardContent className="flex flex-col gap-3">
            <Button
              className="royal-gradient border-0 text-primary-foreground"
              onClick={() =>
                setOfferDraft(
                  listing.priceCents !== null
                    ? `Hi! I can offer ${formatPrice(listing.priceCents, currency, rates)} for ${listing.publicId}.`
                    : `Hi! I'm interested in ${listing.publicId}.`,
                )
              }
            >
              <HandCoins aria-hidden="true" className="size-4" />
              Make Offer
            </Button>

            <div className="flex items-center gap-2">
              <div className="flex-1 truncate rounded-lg border border-border/60 bg-muted/40 px-3 py-2 font-mono text-sm">
                {listing.seller.contactPhone ? (
                  phoneRevealed ? (
                    <a href={`tel:${listing.seller.contactPhone}`} className="text-foreground">
                      {listing.seller.contactPhone}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">+251 •• ••• ••••</span>
                  )
                ) : (
                  <span className="text-muted-foreground">Phone hidden</span>
                )}
              </div>
              {listing.seller.contactPhone ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPhoneRevealed(true)}
                  disabled={phoneRevealed}
                >
                  <Phone aria-hidden="true" className="size-3.5" />
                  Reveal
                </Button>
              ) : null}
            </div>
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <BadgeCheck aria-hidden="true" className="size-3 text-emerald-500" />
              {listing.seller.kycStatus === "verified"
                ? "KYC-verified seller"
                : "Sellers verify identity for the KYC badge"}
            </p>

            <div className="flex items-center justify-between">
              {isAuthenticated ? (
                <Button
                  variant="outline"
                  size="sm"
                  className={cn("text-muted-foreground")}
                  aria-pressed={favoriteIds.has(listing.id)}
                  onClick={() =>
                    toggleFavorite.mutate({
                      listingId: listing.id,
                      adding: !favoriteIds.has(listing.id),
                    })
                  }
                >
                  <Heart
                    aria-hidden="true"
                    className={cn(
                      "size-3.5",
                      favoriteIds.has(listing.id) && "fill-rose-500 text-rose-500",
                    )}
                  />
                  {favoriteIds.has(listing.id) ? "Saved" : "Save"}
                </Button>
              ) : (
                <span />
              )}
              <ReportDialog listingId={listing.id} publicId={listing.publicId} />
            </div>
          </CardContent>
        </Card>

        <ChatPanel
          listingId={listing.id}
          listingTitle={listing.title}
          sellerId={listing.seller.id}
          sellerName={listing.seller.name}
          sellerAvatarBg={listing.seller.avatarBg}
          initialOffer={offerDraft}
          onOfferUsed={() => setOfferDraft(undefined)}
        />
      </div>
    </div>
  );
}

export function ListingDetailSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}
