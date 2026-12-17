/**
 * Public seller profile: trust header (from the seller's own listings) and
 * the seller's approved listings grid. The dynamic `params` promise is
 * unwrapped inside a Suspense boundary (`cacheComponents` streaming).
 */
import { Suspense } from "react";
import { ListingCardSkeleton } from "@/components/market/listing-card";
import { SellerProfileClient } from "@/components/market/seller-profile-client";

async function SellerBody({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return <SellerProfileClient sellerId={id} />;
}

export default function SellerPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <ListingCardSkeleton />
          <ListingCardSkeleton />
          <ListingCardSkeleton />
        </div>
      }
    >
      <SellerBody params={params} />
    </Suspense>
  );
}
