"use client";

/**
 * The landing page's orchestrated hero artifact: the REAL storefront
 * components (`CategoryRail`, `ListingCardView`) rendering the real
 * seeded demo listings (AD-4821, AD-4808, AD-4795, …) as deterministic
 * static data. Zero network calls, zero Suspense boundaries — the same
 * markup a visitor sees on `/explore`, on a fake browser frame.
 */
import type { CategoryItem } from "@opentrove/client";
import { Megaphone, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CategoryRail } from "@/components/market/category-rail";
import { ListingCardView } from "@/components/market/listing-card";
import { LAUNCH_PREVIEW_LISTINGS } from "@/lib/launch-preview-data";

/** The six seeded categories, mirroring `CATEGORY_SEED` in `packages/db`. */
const PREVIEW_CATEGORIES: CategoryItem[] = [
  {
    id: "preview-cat-electronics",
    slug: "electronics",
    name: "Electronics",
    description: null,
    icon: "laptop",
    parentId: null,
    postFeeCents: 0,
    featuredFeeCents: 900,
    sortOrder: 1,
    attributeSchema: [],
  },
  {
    id: "preview-cat-vehicles",
    slug: "vehicles",
    name: "Vehicles",
    description: null,
    icon: "car",
    parentId: null,
    postFeeCents: 0,
    featuredFeeCents: 2900,
    sortOrder: 2,
    attributeSchema: [],
  },
  {
    id: "preview-cat-realestate",
    slug: "realestate",
    name: "Real Estate",
    description: null,
    icon: "building-2",
    parentId: null,
    postFeeCents: 0,
    featuredFeeCents: 1900,
    sortOrder: 3,
    attributeSchema: [],
  },
  {
    id: "preview-cat-cameras",
    slug: "cameras",
    name: "Cameras",
    description: null,
    icon: "camera",
    parentId: null,
    postFeeCents: 0,
    featuredFeeCents: 900,
    sortOrder: 4,
    attributeSchema: [],
  },
  {
    id: "preview-cat-watches",
    slug: "watches",
    name: "Watches",
    description: null,
    icon: "watch",
    parentId: null,
    postFeeCents: 0,
    featuredFeeCents: 900,
    sortOrder: 5,
    attributeSchema: [],
  },
  {
    id: "preview-cat-furniture",
    slug: "furniture",
    name: "Furniture",
    description: null,
    icon: "armchair",
    parentId: null,
    postFeeCents: 0,
    featuredFeeCents: 900,
    sortOrder: 6,
    attributeSchema: [],
  },
];

export function HeroPreview() {
  const [activeSlug, setActiveSlug] = useState<string | null>(null);

  const visible = useMemo(
    () =>
      LAUNCH_PREVIEW_LISTINGS.filter(
        (listing) => !activeSlug || listing.category.slug === activeSlug,
      ).slice(0, 6),
    [activeSlug],
  );

  return (
    <div
      data-testid="hero-preview"
      className="overflow-hidden rounded-2xl border border-white/15 bg-card text-card-foreground shadow-2xl shadow-black/40"
    >
      {/* Fake browser chrome: the preview is the real /explore surface */}
      <div className="flex items-center gap-2 border-b border-border/70 bg-muted/60 px-4 py-2.5">
        <span aria-hidden="true" className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-rose-400/80" />
          <span className="size-2.5 rounded-full bg-amber-400/80" />
          <span className="size-2.5 rounded-full bg-emerald-400/80" />
        </span>
        <span className="ml-2 flex-1 truncate rounded-md border border-border/60 bg-background/60 px-3 py-1 font-mono text-[11px] text-muted-foreground">
          opentrove.dev/explore
        </span>
      </div>

      {/* Static announcement (same classes as the storefront strip, no API call) */}
      <div
        role="status"
        className="nebula-gradient flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-medium text-primary-foreground"
      >
        <Megaphone aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="line-clamp-1">
          Seeded demo marketplace: 12 prototype listings, real trust scoring, live currency
        </span>
        <X aria-hidden="true" className="size-3.5 shrink-0 opacity-60" />
      </div>

      <div className="flex flex-col gap-3 p-4 sm:p-5">
        {/* Real storefront CategoryRail in interactive (filter) mode */}
        <CategoryRail
          categories={PREVIEW_CATEGORIES}
          activeSlug={activeSlug}
          onCategorySelect={setActiveSlug}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((listing) => (
            <ListingCardView
              key={listing.id}
              listing={listing}
              currency="USD"
              rates={undefined}
              compact
            />
          ))}
        </div>

        <p className="text-center text-[11px] text-muted-foreground sm:text-left">
          Real product components over the seeded demo data — the same cards, categories, and trust
          scores you get after <span className="font-mono">pnpm db:seed</span>.
        </p>
      </div>
    </div>
  );
}
