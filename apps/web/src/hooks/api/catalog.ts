"use client";

/**
 * Catalog hooks: categories (with dynamic attribute schemas), locations,
 * the live currency rate table, and the active storefront announcement.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => api.categories.list(),
    staleTime: 10 * 60_000,
  });
}

export function useLocations() {
  return useQuery({
    queryKey: ["locations"],
    queryFn: () => api.locations.list(),
    staleTime: 10 * 60_000,
  });
}

export function useCurrencyRates() {
  return useQuery({
    queryKey: ["currency-rates"],
    queryFn: () => api.currencies.rates(),
    staleTime: 60 * 60_000,
  });
}

export function useActiveAnnouncement() {
  return useQuery({
    queryKey: ["announcements", "active"],
    queryFn: () => api.announcements.active(),
    staleTime: 5 * 60_000,
  });
}
