/**
 * Storefront & search journeys: seeded grid, announcement strip, category
 * filter, pg_trgm typo-recovery search, currency switch, theme toggle, and
 * the listing detail page with the seller trust card.
 */
import { expect, test } from "@playwright/test";

import { collectPageErrors } from "./helpers";

test.describe("Storefront & search", () => {
  test("home renders the seeded marketplace with announcement strip and listings", async ({
    page,
  }) => {
    const getErrors = collectPageErrors(page);
    await page.goto("/explore");

    // The announcement strip is live (active copy may vary while the demo
    // plugins publish; the seeded copy is restored by the admin journey).
    await expect(page.getByRole("button", { name: "Dismiss announcement" })).toBeVisible();

    // Seeded listing grid shows the prototype inventory. Assert on the real
    // listing title (the card shows imagery, not the public id — the old
    // demo-CDN placeholder tiles are gone since real photography shipped).
    await expect(page.getByText("MacBook Pro M4 Max").first()).toBeVisible();

    // Category rail includes the seeded categories.
    await expect(page.getByRole("link", { name: "Electronics" }).first()).toBeVisible();

    expect(getErrors()).toEqual([]);
  });

  test("clicking the Electronics category filters the grid", async ({ page }) => {
    await page.goto("/explore");
    await page.getByRole("link", { name: "Electronics" }).first().click();
    await expect(page).toHaveURL(/category=electronics/);
    await expect(page.getByText("MacBook Pro M4 Max").first()).toBeVisible();
    // A non-electronics prototype listing is filtered out (Porsche 911 is Vehicles).
    await expect(page.getByText("Porsche 911 Carrera")).toHaveCount(0);
  });

  test("typo search 'Makbook' recovers the MacBook Pro via pg_trgm fuzzy matching", async ({
    page,
  }) => {
    await page.goto("/explore");
    const search = page.getByRole("searchbox", { name: "Search listings" });
    await search.fill("Makbook");
    await search.press("Enter");

    await expect(page).toHaveURL(/q=Makbook/);
    await expect(page.getByText("MacBook Pro").first()).toBeVisible();
  });

  test("switching display currency USD -> ETB re-renders prices", async ({ page }) => {
    await page.goto("/explore");
    const firstPrice = page.locator('[data-testid="listing-price"]').first();
    await expect(firstPrice).toBeVisible();
    const usdText = await firstPrice.textContent();

    await page.getByRole("button", { name: "Change display currency" }).click();
    await page.getByRole("menuitem", { name: "ETB" }).click();

    await expect(firstPrice).toContainText("ETB");
    expect(await firstPrice.textContent()).not.toEqual(usdText);
  });

  test("theme toggle flips the Deep Nebula dark class on <html>", async ({ page }) => {
    await page.goto("/explore");
    const root = page.locator("html");
    const startedDark = await root.evaluate((element) => element.classList.contains("dark"));

    await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).click();

    const toggle = page.getByRole("button", { name: /Switch to (light|dark) theme/ });
    await expect(root).toHaveClass(startedDark ? /^(?!.*\bdark\b).*$/ : /dark/);
    // The toggle label now offers the opposite direction.
    await expect(toggle).toHaveAttribute(
      "aria-label",
      startedDark ? "Switch to dark theme" : "Switch to light theme",
    );

    // And back again — round trip works.
    await toggle.click();
    await expect(root).toHaveClass(startedDark ? /dark/ : /^(?!.*\bdark\b).*$/);
  });

  test("opening AD-4821 shows the listing detail with specs and seller trust card", async ({
    page,
  }) => {
    const getErrors = collectPageErrors(page);
    await page.goto("/listings/AD-4821");

    await expect(page.getByText("MacBook Pro").first()).toBeVisible();
    // Dynamic category attributes compiled from the Electronics schema.
    await expect(page.getByText("Chip / CPU")).toBeVisible();
    // Seller trust card with risk/verification surface.
    await expect(page.getByText("View seller profile")).toBeVisible();
    await expect(page.getByText("Trust", { exact: true })).toBeVisible();

    expect(getErrors()).toEqual([]);
  });
});
