/**
 * Listing edit: loads the listing (owner-only per the API), hydrates the
 * wizard draft, and PATCHes on publish. `params` unwraps inside Suspense.
 */
import { Suspense } from "react";
import { ListingEditClient } from "@/components/post/listing-edit-client";
import { Skeleton } from "@/components/ui/skeleton";

async function EditBody({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return <ListingEditClient id={id} />;
}

export default function ListingEditPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <EditBody params={params} />
    </Suspense>
  );
}
