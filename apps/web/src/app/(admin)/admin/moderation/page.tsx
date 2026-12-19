/**
 * `/admin/moderation` — Moderation Queue & Risk Inspector.
 * `useSearchParams()` reads the quick-jump `q`, so the view sits behind a
 * Suspense boundary (`cacheComponents` requirement).
 */
import { Suspense } from "react";
import { ModerationView } from "@/components/admin/moderation-view";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminModerationPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <ModerationView />
    </Suspense>
  );
}
