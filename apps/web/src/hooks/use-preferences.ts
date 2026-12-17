"use client";

import type { Preferences, SupportedCurrency, UpdatePreferencesInput } from "@opentrove/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
/**
 * Merged preference state for theme / currency / card density.
 *
 * - Signed in: hydrated from `GET /api/v1/me/preferences`, updates persist
 *   through `PATCH /api/v1/me/preferences`.
 * - Guest: read/written through the Zustand persisted fallback.
 *
 * Theme changes apply the `dark` class on `<html>` immediately and store
 * the resolved value in the zero-flash key the pre-paint script reads.
 */
import { useEffect } from "react";
import {
  OPENTROVE_THEME_STORAGE_KEY,
  type OpenTroveTheme,
} from "@/components/theme/theme-provider";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";
import { useMarketplaceUiStore } from "@/stores/marketplace-ui-store";

export function usePreferences() {
  const { isAuthenticated } = useSession();
  const queryClient = useQueryClient();
  const guest = useMarketplaceUiStore();

  const preferencesQuery = useQuery({
    queryKey: ["preferences"],
    queryFn: () => api.me.getPreferences(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  const updateMutation = useMutation({
    mutationFn: (patch: UpdatePreferencesInput) => api.me.updatePreferences(patch),
    onSuccess: (data: Preferences) => queryClient.setQueryData(["preferences"], data),
  });

  const server = preferencesQuery.data;
  const currency: SupportedCurrency =
    isAuthenticated && server
      ? ((server.preferredCurrency as SupportedCurrency) ?? "USD")
      : guest.guestCurrency;
  const theme: OpenTroveTheme =
    isAuthenticated && server
      ? server.theme === "light"
        ? "light"
        : server.theme === "dark"
          ? "dark"
          : resolveSystemTheme()
      : guest.guestTheme;
  const compactCards = isAuthenticated && server ? server.compactCards : guest.guestCompact;

  const setCurrency = (next: SupportedCurrency) => {
    if (isAuthenticated) updateMutation.mutate({ preferredCurrency: next });
    else guest.setGuestCurrency(next);
  };
  const setTheme = (next: OpenTroveTheme) => {
    if (isAuthenticated) updateMutation.mutate({ theme: next });
    else guest.setGuestTheme(next);
  };
  const setCompactCards = (next: boolean) => {
    if (isAuthenticated) updateMutation.mutate({ compactCards: next });
    else guest.setGuestCompact(next);
  };

  return {
    currency,
    theme,
    compactCards,
    setCurrency,
    setTheme,
    setCompactCards,
    isLoading: isAuthenticated && preferencesQuery.isPending,
    save: (patch: Parameters<typeof updateMutation.mutate>[0]) => updateMutation.mutate(patch),
    isSaving: updateMutation.isPending,
    isAuthenticated,
  };
}

function resolveSystemTheme(): OpenTroveTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** Applies the active theme to `<html>` and the zero-flash storage key. */
export function useApplyTheme(theme: OpenTroveTheme): void {
  useEffect(() => {
    const classList = document.documentElement.classList;
    classList.toggle("dark", theme === "dark");
    try {
      window.localStorage.setItem(OPENTROVE_THEME_STORAGE_KEY, theme);
    } catch {
      // Private mode; the class still applies for this session.
    }
  }, [theme]);
}
