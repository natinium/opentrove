/**
 * Listing detail page: lookup works by UUID, `publicId` (`AD-4821`), or
 * slug. Composition happens in the client wrapper (query hooks).
 */
import { ListingDetailClient } from "@/components/market/listing-detail-client";

export default async function ListingDetailPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return <ListingDetailClient id={id} />;
}
