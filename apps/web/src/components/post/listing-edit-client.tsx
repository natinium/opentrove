"use client";

import { SearchX } from "lucide-react";
import Link from "next/link";
/**
 * Edit-mode wrapper: fetches the listing, verifies ownership client-side
 * (the API enforces it authoritatively), hydrates the draft store once,
 * and renders the wizard.
 */
import { useEffect, useRef } from "react";
import { PostWizard } from "@/components/post/post-wizard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useListing } from "@/hooks/api/listings";
import { useSession } from "@/hooks/use-session";
import { useDraftListingStore } from "@/stores/draft-listing-store";

export function ListingEditClient({ id }: Readonly<{ id: string }>) {
  const { data: listing, isLoading, isError } = useListing(id);
  const { user } = useSession();
  const hydrate = useDraftListingStore((state) => state.setField);
  const hydrateRef = useRef(false);

  const isOwner = Boolean(listing && user && listing.userId === user.id);

  // Hydrate the draft store from the listing exactly once per edit visit.
  useEffect(() => {
    if (!listing || isOwner === false || hydrateRef.current) return;
    hydrateRef.current = true;
    hydrate("title", listing.title);
    hydrate("categoryId", listing.categoryId);
    hydrate("locationId", listing.locationId);
    hydrate("price", listing.priceCents !== null ? String(listing.priceCents / 100) : "");
    hydrate("condition", listing.condition);
    hydrate("negotiable", listing.isNegotiable);
    hydrate("attributes", listing.attributes ?? {});
    hydrate("description", listing.description);
    hydrate(
      "images",
      (listing.images ?? []).map((image) => ({
        url: image.url,
        altText: image.altText ?? undefined,
      })),
    );
    hydrate(
      "tier",
      listing.featuredTier === "spotlight"
        ? "spotlight"
        : listing.featured
          ? "featured"
          : "standard",
    );
  }, [listing, isOwner, hydrate]);

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !listing || !isOwner) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 px-4 py-24 text-center sm:px-6">
        <SearchX aria-hidden="true" className="size-10 text-muted-foreground/50" />
        <h1 className="font-display text-xl font-semibold">Listing not editable</h1>
        <p className="text-sm text-muted-foreground">
          It does not exist, or you are not its owner.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link href="/profile">Back to My Listings</Link>
        </Button>
      </div>
    );
  }

  return <PostWizard listing={listing} />;
}
