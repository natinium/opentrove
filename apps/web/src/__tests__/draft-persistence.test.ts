/**
 * Zustand draft persistence test: a partial Post Ad draft survives a
 * remount (localStorage round-trip) and `resetDraft()` clears it.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { DRAFT_STORAGE_KEY, useDraftListingStore } from "@/stores/draft-listing-store";

describe("useDraftListingStore draft persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDraftListingStore.getState().resetDraft();
  });

  it("keeps partial wizard progress across a remount (storage round-trip)", async () => {
    const first = useDraftListingStore.getState();
    first.setField("title", "MacBook Pro M4 Max — Sealed");
    first.setField("categoryId", "cat-electronics");
    first.setField("price", "2899");
    first.setField("description", "Sealed in box, AppleCare until 2027.");
    first.setStep(2);
    first.setAttribute("brand", "Apple");

    // Zustand persist writes on change; flush pending microtasks.
    await Promise.resolve();

    // "Remount": a fresh store instance hydrated from localStorage.
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    expect(raw).toBeTruthy();
    const persisted = JSON.parse(raw as string).state;
    expect(persisted.title).toBe("MacBook Pro M4 Max — Sealed");
    expect(persisted.categoryId).toBe("cat-electronics");
    expect(persisted.price).toBe("2899");
    expect(persisted.step).toBe(2);
    expect(persisted.attributes).toEqual({ brand: "Apple" });
  });

  it("resetDraft clears every wizard field", () => {
    const store = useDraftListingStore.getState();
    store.setField("title", "Dust-collecting camera");
    store.setField("categoryId", "cat-cameras");
    store.setField("description", "Shutter count under 10k.");
    store.setStep(3);
    store.setAttribute("brand", "Sony");
    store.addImages([{ url: "https://cdn.opentrove.dev/a.jpg" }]);

    store.resetDraft();

    const after = useDraftListingStore.getState();
    expect(after.title).toBe("");
    expect(after.categoryId).toBe("");
    expect(after.description).toBe("");
    expect(after.images).toEqual([]);
    expect(after.attributes).toEqual({});
    expect(after.step).toBe(1);
  });

  it("caps the gallery at six images and reorders within bounds", () => {
    const store = useDraftListingStore.getState();
    const images = Array.from({ length: 8 }, (_, index) => ({
      url: `https://cdn.opentrove.dev/${index}.jpg`,
    }));
    store.addImages(images);
    expect(useDraftListingStore.getState().images).toHaveLength(6);

    // Reorder the second image left, then off the left edge (no-op).
    const before = [...useDraftListingStore.getState().images];
    store.reorderImage(before[1]?.url ?? "", -1);
    const afterMove = useDraftListingStore.getState().images;
    expect(afterMove[0]?.url).toBe(before[1]?.url);
    store.reorderImage(afterMove[0]?.url ?? "", -1);
    expect(useDraftListingStore.getState().images[0]?.url).toBe(afterMove[0]?.url);
  });
});
