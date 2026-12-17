"use client";

import type { SupportedCurrency } from "@opentrove/client";
/**
 * Client-only UI state for the marketplace: the Compare Tray (up to three
 * listing ids), the image lightbox target, the guest preference fallback
 * (used whenever no session exists), and the dismissed announcement id.
 *
 * Server state (listings, categories, …) is owned by TanStack Query — never
 * duplicated here. Only the guest preference fallback and the dismissed
 * announcement id persist across reloads.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { OpenTroveTheme } from "@/components/theme/theme-provider";

export interface MarketplaceUiState {
  /** Compare Tray members (max 3). */
  compareIds: string[];
  toggleCompare: (listingId: string) => void;
  clearCompare: () => void;
  /** Image lightbox (gallery url list + active index). */
  lightbox: { urls: string[]; index: number } | null;
  openLightbox: (urls: string[], index: number) => void;
  closeLightbox: () => void;
  setLightboxIndex: (index: number) => void;
  /** Guest preference fallback (persisted). */
  guestCurrency: SupportedCurrency;
  guestTheme: OpenTroveTheme;
  guestCompact: boolean;
  setGuestCurrency: (currency: SupportedCurrency) => void;
  setGuestTheme: (theme: OpenTroveTheme) => void;
  setGuestCompact: (compact: boolean) => void;
  /** Dismissed storefront announcement (persisted by announcement id). */
  dismissedAnnouncementId: string | null;
  dismissAnnouncement: (id: string) => void;
}

const MAX_COMPARE = 3;

export const useMarketplaceUiStore = create<MarketplaceUiState>()(
  persist(
    (set) => ({
      compareIds: [],
      toggleCompare: (listingId) =>
        set((state) => {
          if (state.compareIds.includes(listingId)) {
            return { compareIds: state.compareIds.filter((id) => id !== listingId) };
          }
          if (state.compareIds.length >= MAX_COMPARE) return state;
          return { compareIds: [...state.compareIds, listingId] };
        }),
      clearCompare: () => set({ compareIds: [] }),
      lightbox: null,
      openLightbox: (urls, index) => set({ lightbox: { urls, index } }),
      closeLightbox: () => set({ lightbox: null }),
      setLightboxIndex: (index) =>
        set((state) => (state.lightbox ? { lightbox: { ...state.lightbox, index } } : state)),
      guestCurrency: "USD",
      guestTheme: "dark",
      guestCompact: false,
      setGuestCurrency: (guestCurrency) => set({ guestCurrency }),
      setGuestTheme: (guestTheme) => set({ guestTheme }),
      setGuestCompact: (guestCompact) => set({ guestCompact }),
      dismissedAnnouncementId: null,
      dismissAnnouncement: (id) => set({ dismissedAnnouncementId: id }),
    }),
    {
      name: "opentrove-marketplace-ui",
      version: 1,
      partialize: (state) => ({
        guestCurrency: state.guestCurrency,
        guestTheme: state.guestTheme,
        guestCompact: state.guestCompact,
        dismissedAnnouncementId: state.dismissedAnnouncementId,
      }),
    },
  ),
);
