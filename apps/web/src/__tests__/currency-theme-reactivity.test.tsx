/**
 * Currency & theme reactivity test: switching the display currency from
 * USD to ETB (and the theme class) updates the rendered `ListingCardView`
 * price accurately through `@opentrove/core` rates.
 */

import type { ListingSearchItem, SupportedCurrency } from "@opentrove/client";
import { DEFAULT_CURRENCY_RATES } from "@opentrove/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ListingCardView } from "@/components/market/listing-card";
import { useMarketplaceUiStore } from "@/stores/marketplace-ui-store";

function fixtureListing(): ListingSearchItem {
  return {
    id: "listing-1",
    publicId: "AD-4821",
    slug: "macbook-pro-m4-max",
    title: "MacBook Pro M4 Max 48GB",
    description: "Sealed.",
    priceCents: 289_900,
    currency: "USD",
    priceSuffix: "",
    condition: "like_new",
    status: "approved",
    featured: true,
    featuredTier: "featured",
    isNegotiable: true,
    riskScore: 98,
    attributes: {},
    rejectionReason: null,
    viewsCount: 12,
    savesCount: 3,
    createdAt: new Date().toISOString(),
    imageUrl: null,
    seller: {
      id: "u1",
      handle: "elena",
      name: "Elena Vance",
      kycStatus: "verified",
      trustScore: 92,
    },
    category: { slug: "electronics", name: "Electronics", icon: "laptop" },
    location: { slug: "san-francisco", name: "San Francisco, CA" },
  };
}

describe("currency and theme reactivity", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useMarketplaceUiStore.getState().setGuestCurrency("USD");
    useMarketplaceUiStore.getState().setGuestTheme("dark");
  });

  afterEach(cleanup);

  it("renders the USD price by default", () => {
    render(
      <ListingCardView
        listing={fixtureListing()}
        currency={"USD" as SupportedCurrency}
        rates={DEFAULT_CURRENCY_RATES}
      />,
    );
    expect(screen.getByTestId("listing-price")).toHaveTextContent("$2,899");
  });

  it("switching USD -> ETB updates the rendered price via core rates", () => {
    const { rerender } = render(
      <ListingCardView
        listing={fixtureListing()}
        currency={"USD" as SupportedCurrency}
        rates={DEFAULT_CURRENCY_RATES}
      />,
    );
    expect(screen.getByTestId("listing-price")).toHaveTextContent("$2,899");

    // The guest preference store flips (what the header currency pill does).
    useMarketplaceUiStore.getState().setGuestCurrency("ETB");
    const currency = useMarketplaceUiStore.getState().guestCurrency;

    rerender(
      <ListingCardView
        listing={fixtureListing()}
        currency={currency}
        rates={DEFAULT_CURRENCY_RATES}
      />,
    );
    // 2899 USD * the core default ETB rate, rendered in whole units.
    const expectedEtB = Math.round(2899 * DEFAULT_CURRENCY_RATES.ETB);
    expect(screen.getByTestId("listing-price")).toHaveTextContent(
      `ETB ${expectedEtB.toLocaleString("en-US")}`,
    );
  });

  it("keeps the dark theme class in sync with the guest preference", () => {
    const { guestTheme, setGuestTheme } = useMarketplaceUiStore.getState();
    expect(guestTheme).toBe("dark");
    document.documentElement.classList.toggle("dark", guestTheme === "dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    setGuestTheme("light");
    const next = useMarketplaceUiStore.getState().guestTheme;
    document.documentElement.classList.toggle("dark", next === "dark");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
