/**
 * Listing edit: loads the listing (owner-only per the API), hydrates the
 * wizard draft, and PATCHes on publish.
 */
import { ListingEditClient } from "@/components/post/listing-edit-client";

export default async function ListingEditPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return <ListingEditClient id={id} />;
}
