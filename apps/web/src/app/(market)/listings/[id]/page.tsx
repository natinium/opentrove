/**
 * Listing detail page: lookup works by UUID, `publicId` (`AD-4821`), or
 * slug. The dynamic `params` promise is unwrapped inside a Suspense
 * boundary (`cacheComponents` streaming).
 */
import { Suspense } from "react";
import { ListingDetailClient } from "@/components/market/listing-detail-client";
import { ListingDetailSkeleton } from "@/components/market/listing-detail-view";

async function ListingBody({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return <ListingDetailClient id={id} />;
}

export default function ListingDetailPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  return (
    <Suspense fallback={<ListingDetailSkeleton />}>
      <ListingBody params={params} />
    </Suspense>
  );
}
