/**
 * Admin control-plane journeys: the 403 RBAC gate for regular users, the
 * Bento overview with TanStack Charts SVG, the moderation queue with the
 * seeded flagged listing, and the storefront announcement publisher.
 */
import { expect, test } from "@playwright/test";

import { collectPageErrors, demoSignIn } from "./helpers";

const SEEDED_BANNER =
  "Welcome to the OpenTrove beta — zero listing fees during launch week. Trade safely: keep payments on-platform.";

test.describe("Admin control plane", () => {
  test("regular user visiting /admin is blocked by the RBAC gate", async ({ page }) => {
    await demoSignIn(page, "Elena (SF)");
    await page.goto("/admin");
    await expect(page.getByText("403 — Access Denied")).toBeVisible();
    await expect(page.getByRole("link", { name: /back to/i })).toBeVisible();
  });

  test("admin sign-in opens the Bento overview with TanStack Charts SVG and a clean console", async ({
    page,
  }) => {
    const getErrors = collectPageErrors(page);
    await demoSignIn(page, "Demo Admin");
    await page.goto("/admin");

    await expect(page.getByText("Storefront Notice Banner", { exact: true })).toBeVisible();
    // Phase 9C replaced the Chart.js <canvas> surface with TanStack Charts SVG.
    const charts = page.locator("svg.ts-chart");
    await expect(charts.first()).toBeVisible();
    expect(await charts.count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(getErrors()).toEqual([]);
  });

  test("moderation queue shows the seeded flagged listing AD-4777 with risk score 8", async ({
    page,
  }) => {
    await demoSignIn(page, "Demo Admin");
    await page.goto("/admin/moderation");

    const row = page.getByRole("row", { name: /AD-4777/ }).first();
    await expect(row).toBeVisible();
    // The row carries the flagged status badge and the seeded risk score (< 50).
    await expect(row).toContainText("flagged");
    await expect(row).toContainText("8");

    // Open the side-by-side Risk Inspector for the scam keyword reasons.
    await row.getByRole("button", { name: "Inspect" }).click();
    await expect(page.getByText(/wire transfer/i).first()).toBeVisible();
  });

  test("publishing then restoring the announcement updates the storefront strip", async ({
    page,
  }) => {
    await demoSignIn(page, "Demo Admin");

    // Capture the active strip state, then publish an E2E banner.
    await page.goto("/explore");
    await expect(page.getByRole("button", { name: "Dismiss announcement" })).toBeVisible();

    await page.goto("/admin");
    const bannerInput = page.getByLabel("Announcement text");
    await bannerInput.fill("E2E banner: Playwright announcement cutover verified");
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText(/banner published/i)).toBeVisible();

    await page.goto("/explore");
    await expect(
      page.getByText("E2E banner: Playwright announcement cutover verified"),
    ).toBeVisible();

    // Restore the seeded banner so the showcase keeps its copy.
    await page.goto("/admin");
    await page.getByLabel("Announcement text").fill(SEEDED_BANNER);
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText(/banner published/i)).toBeVisible();

    await page.goto("/explore");
    await expect(page.getByText(/zero listing fees during launch week/i)).toBeVisible();
  });
});
