/**
 * Public seller profile: trust header (from the seller's own listings) and
 * the seller's approved listings grid.
 */
import { SellerProfileClient } from "@/components/market/seller-profile-client";

export default async function SellerPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return <SellerProfileClient sellerId={id} />;
}
