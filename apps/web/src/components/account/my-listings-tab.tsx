"use client";

import type { ListingSearchItem } from "@opentrove/client";
import { Flame, Gem, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
/**
 * My Listings tab: the signed-in user's listings in EVERY status with
 * status badges, visible rejection reasons, and quick actions — Edit,
 * Boost ($9 / $24), Mark Sold / Relist, and Delete.
 */
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ListingCardView } from "@/components/market/listing-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrencyRates } from "@/hooks/api/catalog";
import {
  useBoostListing,
  useDeleteListing,
  useMyListings,
  useUpdateListing,
} from "@/hooks/api/listings";
import { usePreferences } from "@/hooks/use-preferences";
import { STATUS_STYLES } from "@/lib/format";

const BOOST_TIERS = [
  {
    tier: "featured" as const,
    label: "Featured — 7 days",
    fee: "$9",
    description: "Amber badge, top of the feed.",
  },
  {
    tier: "spotlight" as const,
    label: "Spotlight — Hero",
    fee: "$24",
    description: "Nebula hero placement, maximum reach.",
  },
];

function StatusBadge({ status }: Readonly<{ status: ListingSearchItem["status"] }>) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLES[status] ?? STATUS_STYLES.draft}`}
    >
      {status.replace("_", " ")}
    </span>
  );
}

export function MyListingsTab() {
  const { data: listings, isLoading } = useMyListings();
  const { currency } = usePreferences();
  const { data: rateData } = useCurrencyRates();
  const updateListing = useUpdateListing();
  const deleteListing = useDeleteListing();
  const boostListing = useBoostListing();
  const [boostTarget, setBoostTarget] = useState<ListingSearchItem | null>(null);

  const markSold = (listing: ListingSearchItem) => {
    updateListing.mutate(
      { id: listing.id, patch: { status: "sold" } },
      {
        onSuccess: () => toast.success(`${listing.publicId} marked as sold`),
        onError: () => toast.error("Could not update the listing."),
      },
    );
  };

  const relist = (listing: ListingSearchItem) => {
    updateListing.mutate(
      { id: listing.id, patch: { status: "paused" } },
      {
        onSuccess: () => toast.success(`${listing.publicId} relisted as paused — ready to resume`),
        onError: () => toast.error("Could not relist."),
      },
    );
  };

  const remove = (listing: ListingSearchItem) => {
    deleteListing.mutate(listing.id, {
      onSuccess: () => toast.success(`${listing.publicId} deleted`),
      onError: () => toast.error("Could not delete the listing."),
    });
  };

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

  if (!listings || listings.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-16 text-center">
        <p className="font-display font-semibold">No listings yet</p>
        <p className="text-sm text-muted-foreground">Post your first ad — it takes a minute.</p>
        <Button asChild size="sm" className="royal-gradient border-0 text-primary-foreground">
          <Link href="/post">
            <Plus aria-hidden="true" className="size-3.5" />
            Post Ad
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {listings.map((listing) => (
          <div key={listing.id} className="flex flex-col gap-2">
            <div className="relative">
              <ListingCardView listing={listing} currency={currency} rates={rateData?.rates} />
              <div className="absolute top-2.5 left-2.5 z-10">
                <StatusBadge status={listing.status} />
              </div>
            </div>
            <div className="flex flex-col gap-1 px-1">
              {listing.status === "rejected" ? (
                <p
                  role="note"
                  className="rounded-md bg-rose-500/10 px-2 py-1 text-[11px] text-rose-500"
                >
                  Moderation:{" "}
                  {listing.rejectionReason ? listing.rejectionReason : "this listing was rejected."}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-1.5">
                <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                  <Link href={`/listings/${listing.id}/edit`}>
                    <Pencil aria-hidden="true" className="size-3" />
                    Edit
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs text-amber-600 dark:text-amber-400"
                  disabled={boostListing.isPending}
                  onClick={() => setBoostTarget(listing)}
                >
                  <Flame aria-hidden="true" className="size-3" />
                  Boost
                </Button>
                {listing.status === "sold" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={updateListing.isPending}
                    onClick={() => relist(listing)}
                  >
                    <RefreshCw aria-hidden="true" className="size-3" />
                    Relist
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={updateListing.isPending}
                    onClick={() => markSold(listing)}
                  >
                    Mark Sold
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${listing.publicId}`}
                  className="ml-auto h-7 text-xs text-destructive hover:text-destructive"
                  disabled={deleteListing.isPending}
                  onClick={() => remove(listing)}
                >
                  <Trash2 aria-hidden="true" className="size-3" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Boost dialog */}
      <Dialog open={boostTarget !== null} onOpenChange={(open) => !open && setBoostTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Boost {boostTarget?.publicId}</DialogTitle>
            <DialogDescription>
              Paid visibility through the featured boosts ledger — your card stays live for 7 days
              on Featured, or owns the hero on Spotlight.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {BOOST_TIERS.map((tier) => (
              <button
                key={tier.tier}
                type="button"
                className="flex items-center gap-3 rounded-xl border border-border/70 p-3 text-left transition-colors hover:border-primary/50"
                disabled={boostListing.isPending}
                onClick={() => {
                  if (!boostTarget) return;
                  boostListing.mutate(
                    { id: boostTarget.id, tier: tier.tier },
                    {
                      onSuccess: () => {
                        toast.success(`${boostTarget.publicId} boosted to ${tier.tier}`);
                        setBoostTarget(null);
                      },
                      onError: () => toast.error("Boost failed."),
                    },
                  );
                }}
              >
                <span
                  aria-hidden="true"
                  className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500"
                >
                  {tier.tier === "featured" ? (
                    <Flame className="size-4" />
                  ) : (
                    <Gem className="size-4" />
                  )}
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">{tier.label}</span>
                  <span className="block text-xs text-muted-foreground">{tier.description}</span>
                </span>
                <span className="font-display font-bold text-primary">{tier.fee}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
