/**
 * Dynamic Post Form test: switching the wizard's category from
 * Electronics to Vehicles must render the `Year`, `Mileage`,
 * `Transmission`, and `Title Status` fields (compiled from the category's
 * JSONB `attributeSchema`), and Zod v4 must block step advancement while
 * required fields are missing.
 */

import type { CategoryItem } from "@opentrove/client";
import { DEFAULT_CURRENCY_RATES } from "@opentrove/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StepDetails, type StepDetailsOutcome } from "@/components/post/step-details";
import { DRAFT_STORAGE_KEY, useDraftListingStore } from "@/stores/draft-listing-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const ELECTRONICS: CategoryItem = {
  id: "cat-electronics",
  slug: "electronics",
  name: "Electronics",
  description: null,
  icon: "laptop",
  parentId: null,
  postFeeCents: 0,
  featuredFeeCents: 900,
  sortOrder: 1,
  attributeSchema: [
    { key: "brand", label: "Brand", type: "text", required: true, filterable: true },
    { key: "storage", label: "Storage", type: "text" },
  ],
};

const VEHICLES: CategoryItem = {
  id: "cat-vehicles",
  slug: "vehicles",
  name: "Vehicles",
  description: null,
  icon: "car",
  parentId: null,
  postFeeCents: 0,
  featuredFeeCents: 2400,
  sortOrder: 2,
  attributeSchema: [
    {
      key: "year",
      label: "Year",
      type: "number",
      required: true,
      min: 1960,
      max: 2027,
      filterable: true,
    },
    { key: "mileage", label: "Mileage", type: "text", required: true },
    {
      key: "transmission",
      label: "Transmission",
      type: "select",
      options: ["Automatic", "Manual", "PDK"],
      filterable: true,
    },
    {
      key: "title_status",
      label: "Title Status",
      type: "select",
      options: ["Clean", "Salvage", "Rebuilt"],
    },
  ],
};

const LOCATIONS = [
  {
    id: "loc-1",
    slug: "addis-ababa",
    name: "Addis Ababa, ET",
    region: null,
    countryCode: "ET",
    isActive: true,
  },
];

function renderStep(onValidated: (outcome: StepDetailsOutcome) => void) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <StepDetails
        categories={[ELECTRONICS, VEHICLES]}
        locations={LOCATIONS}
        currency="USD"
        rates={DEFAULT_CURRENCY_RATES}
        onValidated={onValidated}
      />
    </QueryClientProvider>,
  );
}

describe("dynamic post form (category attributes)", () => {
  beforeEach(() => {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    useDraftListingStore.getState().resetDraft();
  });

  afterEach(() => {
    cleanup();
    useDraftListingStore.getState().resetDraft();
  });

  it("renders no vehicle fields while Electronics is selected", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderStep(vi.fn());

    await user.click(screen.getByRole("combobox", { name: /category/i }));
    await user.click(await screen.findByRole("option", { name: "Electronics" }));

    expect(await screen.findByLabelText(/Brand \*/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Year \*/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Mileage \*/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Transmission/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Title Status/)).not.toBeInTheDocument();
  });

  it("switching to Vehicles renders Year, Mileage, Transmission, Title Status", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderStep(vi.fn());

    await user.click(screen.getByRole("combobox", { name: /category/i }));
    await user.click(await screen.findByRole("option", { name: "Vehicles" }));

    expect(await screen.findByLabelText(/Year \*/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Mileage \*/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Transmission/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Title Status/)).toBeInTheDocument();
  });

  it("blocks step advancement while required base fields fail Zod v4", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onValidated = vi.fn();
    renderStep(onValidated);

    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Zod blocks the submit handler entirely: headline is too short.
    expect(await screen.findByText(/Headline needs at least 6 characters/i)).toBeInTheDocument();
    expect(onValidated).not.toHaveBeenCalled();
    expect(useDraftListingStore.getState().step).toBe(1);
  });

  it("blocks advancement when required vehicle attributes are empty", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onValidated = vi.fn();
    renderStep(onValidated);

    await user.type(screen.getByLabelText(/headline/i), "Porsche 911 Carrera S — Immaculate");
    await user.click(screen.getByRole("combobox", { name: /category/i }));
    await user.click(await screen.findByRole("option", { name: "Vehicles" }));
    await user.type(screen.getByLabelText(/^Price/i), "145000");
    await user.click(screen.getByRole("combobox", { name: /location/i }));
    await user.click(await screen.findByRole("option", { name: /Addis Ababa/i }));
    await user.click(screen.getByRole("button", { name: /continue/i }));

    await waitFor(() => expect(onValidated).toHaveBeenCalled());
    const errors = onValidated.mock.calls[0]?.[0]?.attributeErrors as Record<string, string>;
    expect(errors.year).toContain("Year");
    expect(errors.mileage).toContain("Mileage");
    expect(useDraftListingStore.getState().step).toBe(1);
  });

  it("advances to step 2 once every required vehicle attribute is valid", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onValidated = vi.fn();
    renderStep(onValidated);

    await user.type(screen.getByLabelText(/headline/i), "Porsche 911 Carrera S — Immaculate");
    await user.click(screen.getByRole("combobox", { name: /category/i }));
    await user.click(await screen.findByRole("option", { name: "Vehicles" }));
    await user.type(screen.getByLabelText(/^Price/i), "145000");
    await user.click(screen.getByRole("combobox", { name: /location/i }));
    await user.click(await screen.findByRole("option", { name: /Addis Ababa/i }));

    await user.type(await screen.findByLabelText(/Year \*/), "2021");
    await user.type(screen.getByLabelText(/Mileage \*/), "18,400 km");
    await user.click(screen.getByLabelText(/Transmission/));
    await user.click(await screen.findByRole("option", { name: "PDK" }));
    await user.click(screen.getByLabelText(/Title Status/));
    await user.click(await screen.findByRole("option", { name: "Clean" }));

    await user.click(screen.getByRole("button", { name: /continue/i }));

    await waitFor(() => {
      expect(onValidated).toHaveBeenCalledWith({ attributeErrors: {} });
    });
    expect(useDraftListingStore.getState().step).toBe(2);
    expect(useDraftListingStore.getState().attributes).toMatchObject({
      year: 2021,
      mileage: "18,400 km",
      transmission: "PDK",
      title_status: "Clean",
    });
  });
});
