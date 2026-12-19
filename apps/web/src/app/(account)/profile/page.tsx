import { Suspense } from "react";
import { ProfileView } from "@/components/account/profile-view";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      }
    >
      <ProfileView />
    </Suspense>
  );
}
