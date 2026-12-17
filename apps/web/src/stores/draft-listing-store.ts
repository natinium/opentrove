"use client";

import type { ListingCondition } from "@opentrove/client";
/**
 * Multi-step Post Ad wizard draft, persisted to `localStorage` so a refresh
 * (or an accidental back navigation) never loses progress. Server state
 * stays out — only draft form fields live here.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type DraftTier = "standard" | "featured" | "spotlight";

export interface DraftImage {
  url: string;
  altText?: string;
}

export interface DraftListingState {
  step: 1 | 2 | 3;
  title: string;
  categoryId: string;
  locationId: string | null;
  /** Raw USD major-unit input ("" until typed). */
  price: string;
  condition: ListingCondition;
  negotiable: boolean;
  attributes: Record<string, unknown>;
  description: string;
  images: DraftImage[];
  tier: DraftTier;
  setStep: (step: 1 | 2 | 3) => void;
  setField: <K extends keyof DraftListingState>(key: K, value: DraftListingState[K]) => void;
  setAttribute: (key: string, value: unknown) => void;
  addImages: (images: DraftImage[]) => void;
  removeImage: (url: string) => void;
  reorderImage: (url: string, direction: -1 | 1) => void;
  resetDraft: () => void;
}

const INITIAL: Omit<
  DraftListingState,
  | "setStep"
  | "setField"
  | "setAttribute"
  | "addImages"
  | "removeImage"
  | "reorderImage"
  | "resetDraft"
> = {
  step: 1,
  title: "",
  categoryId: "",
  locationId: null,
  price: "",
  condition: "good",
  negotiable: true,
  attributes: {},
  description: "",
  images: [],
  tier: "standard",
};

export const DRAFT_STORAGE_KEY = "opentrove-draft-listing";

export const useDraftListingStore = create<DraftListingState>()(
  persist(
    (set) => ({
      ...INITIAL,
      setStep: (step) => set({ step }),
      setField: (key, value) => set({ [key]: value } as Partial<DraftListingState>),
      setAttribute: (key, value) =>
        set((state) => ({ attributes: { ...state.attributes, [key]: value } })),
      addImages: (images) => set((state) => ({ images: [...state.images, ...images].slice(0, 6) })),
      removeImage: (url) =>
        set((state) => ({ images: state.images.filter((image) => image.url !== url) })),
      reorderImage: (url, direction) =>
        set((state) => {
          const index = state.images.findIndex((image) => image.url === url);
          const target = index + direction;
          const moved = state.images[index];
          if (index < 0 || target < 0 || target >= state.images.length || !moved) return state;
          const images = [...state.images];
          images.splice(index, 1);
          images.splice(target, 0, moved);
          return { ...state, images };
        }),
      resetDraft: () => set({ ...INITIAL, attributes: {} }),
    }),
    {
      name: DRAFT_STORAGE_KEY,
      version: 1,
      // Only the wizard data persists — transient state (step) rides along
      // so an interrupted wizard resumes exactly where it was.
      partialize: (state) => ({
        step: state.step,
        title: state.title,
        categoryId: state.categoryId,
        locationId: state.locationId,
        price: state.price,
        condition: state.condition,
        negotiable: state.negotiable,
        attributes: state.attributes,
        description: state.description,
        images: state.images,
        tier: state.tier,
      }),
    },
  ),
);
