"use client";

import type { ListingSearchItem, SupportedCurrency } from "@opentrove/client";
import { BadgeCheck, Bookmark, BookmarkCheck, Clock, Eye, Flame, Gem, Scale } from "lucide-react";
import Link from "next/link";
/**
 * The marketplace listing card.
 *
 * - `ListingCardView` is the pure presentational card (image with graceful
 *   fallback, live-currency price, badges, trust, meta) reused by the
 *   storefront grid, the Saved Items tab, and the wizard's live preview.
 * - `ListingCard` wraps it with the optimistic heart (favorites) and the
 *   Compare Tray checkbox.
 */
import { type ComponentType, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFavoriteIds, useToggleFavorite } from "@/hooks/api/favorites";
import { useSession } from "@/hooks/use-session";
import { categoryIcon } from "@/lib/category-icons";
import {
  conditionLabel,
  formatPrice,
  initials,
  type RateTable,
  timeAgo,
  trustLabel,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMarketplaceUiStore } from "@/stores/marketplace-ui-store";

/** Minimal listing shape the presentational card needs (grid + preview). */
export type CardListing = Pick<
  ListingSearchItem,
  | "id"
  | "publicId"
  | "slug"
  | "title"
  | "priceCents"
  | "priceSuffix"
  | "condition"
  | "status"
  | "featured"
  | "featuredTier"
  | "isNegotiable"
  | "attributes"
  | "viewsCount"
  | "savesCount"
  | "createdAt"
  | "imageUrl"
> & {
  seller: Pick<ListingSearchItem["seller"], "name" | "kycStatus" | "trustScore">;
  category: Pick<ListingSearchItem["category"], "slug" | "name" | "icon">;
  location?: { slug: string; name: string } | null;
};

export function ListingImage({
  listing,
  className,
  icon,
}: Readonly<{
  listing: CardListing;
  className?: string;
  icon: ComponentType<{ className?: string }>;
}>) {
  const [failed, setFailed] = useState(false);
  const Icon = icon;
  if (!listing.imageUrl || failed) {
    // Stylized placeholder: missing art (broken upload, purged CDN object)
    // renders as a Deep Nebula tile instead of a broken image glyph.
    return (
      <div
        aria-hidden="true"
        className={cn(
          "nebula-gradient nebula-stars relative flex h-full w-full items-center justify-center overflow-hidden",
          className,
        )}
      >
        <Icon className="size-10 text-white/70" />
        <span className="absolute bottom-2 right-2 font-mono text-[10px] text-white/50">
          {listing.publicId}
        </span>
      </div>
    );
  }
  return (
    // biome-ignore lint/performance/noImgElement: demo CDN images vary in size; plain img keeps the card grid fluid
    <img
      src={listing.imageUrl}
      alt={listing.title}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}

export function ListingCardView({
  listing,
  currency,
  rates,
  compact = false,
  view = "grid",
  className,
}: Readonly<{
  listing: CardListing;
  currency: SupportedCurrency;
  rates: RateTable;
  compact?: boolean;
  view?: "grid" | "list";
  className?: string;
}>) {
  const Icon = categoryIcon(listing.category.icon);
  const verified = listing.seller.kycStatus === "verified";
  const price = formatPrice(listing.priceCents, currency, rates, listing.priceSuffix);

  return (
    <div
      data-testid="listing-card"
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-border/70 bg-card transition-all hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5",
        view === "list" ? "sm:flex-row" : "",
        compact ? "gap-2 p-2.5" : "gap-3 p-3",
        className,
      )}
    >
      <Link
        href={`/listings/${listing.publicId}`}
        className={cn(
          "block shrink-0 overflow-hidden rounded-lg",
          view === "list" ? "aspect-square w-full sm:w-40" : "aspect-[4/3] w-full",
        )}
      >
        <ListingImage listing={listing} icon={Icon} />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {listing.featured ? (
            <Badge className="gap-1 border-0 bg-amber-500/15 text-amber-500">
              {listing.featuredTier === "spotlight" ? (
                <Gem aria-hidden="true" className="size-3" />
              ) : (
                <Flame aria-hidden="true" className="size-3" />
              )}
              {listing.featuredTier === "spotlight" ? "Spotlight" : "Featured"}
            </Badge>
          ) : null}
          {listing.status === "sold" ? <Badge variant="secondary">Sold</Badge> : null}
          {listing.isNegotiable ? (
            <Badge variant="outline" className="border-border/60 text-muted-foreground">
              OBO
            </Badge>
          ) : null}
          <span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
            <Clock aria-hidden="true" className="size-3" />
            {timeAgo(listing.createdAt)}
          </span>
        </div>

        <Link
          href={`/listings/${listing.publicId}`}
          className={cn(
            "line-clamp-2 font-display font-semibold text-foreground transition-colors group-hover:text-primary",
            compact ? "text-sm" : "text-base",
          )}
        >
          {listing.title}
        </Link>

        <p
          data-testid="listing-price"
          className={cn("font-display font-bold text-primary", compact ? "text-base" : "text-lg")}
        >
          {price}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-4 items-center justify-center rounded-full text-[8px] font-bold text-white",
                verified ? "bg-emerald-600" : "bg-muted-foreground/40",
              )}
            >
              {initials(listing.seller.name)}
            </span>
            {verified ? (
              <BadgeCheck aria-label="KYC verified seller" className="size-3.5 text-emerald-500" />
            ) : null}
            {trustLabel(listing.seller.trustScore)}
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <Icon aria-hidden="true" className="size-3" />
            {listing.category.name}
          </span>
          {listing.location ? (
            <span className="hidden items-center gap-1 md:flex">{listing.location.name}</span>
          ) : null}
          <span className="flex items-center gap-1">{conditionLabel(listing.condition)}</span>
          <span className="flex items-center gap-1">
            <Eye aria-hidden="true" className="size-3" />
            {listing.viewsCount}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Grid card with optimistic favorite heart + compare checkbox. */
export function ListingCard({
  listing,
  currency,
  rates,
  compact = false,
  view = "grid",
  actions,
}: Readonly<{
  listing: CardListing;
  currency: SupportedCurrency;
  rates: RateTable;
  compact?: boolean;
  view?: "grid" | "list";
  actions?: React.ReactNode;
}>) {
  const { isAuthenticated } = useSession();
  const favoriteIds = useFavoriteIds();
  const toggleFavorite = useToggleFavorite();
  const { compareIds, toggleCompare } = useMarketplaceUiStore();

  const isFavorite = favoriteIds.has(listing.id);
  const inCompare = compareIds.includes(listing.id);

  return (
    <div className="relative">
      <ListingCardView
        listing={listing}
        currency={currency}
        rates={rates}
        compact={compact}
        view={view}
      />
      <div className="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5">
        {isAuthenticated ? (
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label={isFavorite ? "Remove from saved items" : "Save item"}
            aria-pressed={isFavorite}
            className={cn(
              "size-8 rounded-full shadow-sm backdrop-blur",
              isFavorite && "text-rose-500",
            )}
            onClick={() => toggleFavorite.mutate({ listingId: listing.id, adding: !isFavorite })}
          >
            {isFavorite ? (
              <BookmarkCheck aria-hidden="true" className="size-4" />
            ) : (
              <Bookmark aria-hidden="true" className="size-4" />
            )}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={inCompare ? "Remove from compare" : "Add to compare"}
          aria-pressed={inCompare}
          className={cn("size-8 rounded-full shadow-sm backdrop-blur", inCompare && "text-primary")}
          onClick={() => toggleCompare(listing.id)}
        >
          <Scale aria-hidden="true" className="size-4" />
        </Button>
      </div>
      {actions}
    </div>
  );
}

/** Card-shaped skeleton for loading states. */
export function ListingCardSkeleton({ view = "grid" }: Readonly<{ view?: "grid" | "list" }>) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-3",
        view === "list" ? "sm:flex-row" : "",
      )}
    >
      <Skeleton
        className={cn(
          "rounded-lg",
          view === "list" ? "aspect-square w-full sm:w-40" : "aspect-[4/3] w-full",
        )}
      />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-5 w-5/6" />
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}
