"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
/**
 * Global client providers: TanStack Query, the merged theme/currency
 * preference sync, and the Deep Nebula sonner toaster.
 */
import { useState } from "react";
import { Toaster } from "sonner";
import { useApplyTheme, usePreferences } from "@/hooks/use-preferences";

/** Applies the active theme class before anything interactive renders. */
function PreferenceSync() {
  const { theme } = usePreferences();
  useApplyTheme(theme);
  return null;
}

export function AppProviders({ children }: Readonly<{ children: React.ReactNode }>) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PreferenceSync />
      {children}
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: "!bg-card !text-card-foreground !border-border !rounded-xl !font-sans !text-sm",
            description: "!text-muted-foreground",
            actionButton: "!bg-primary !text-primary-foreground",
            cancelButton: "!bg-muted !text-muted-foreground",
          },
        }}
      />
    </QueryClientProvider>
  );
}
