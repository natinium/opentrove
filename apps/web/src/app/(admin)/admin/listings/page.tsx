/**
 * `/admin/listings` — All Inventory (server shell; `useSearchParams()` in
 * the view sits behind this Suspense boundary for `cacheComponents`).
 */
import { Suspense } from "react";
import { InventoryView } from "@/components/admin/inventory-view";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminListingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <InventoryView />
    </Suspense>
  );
}
