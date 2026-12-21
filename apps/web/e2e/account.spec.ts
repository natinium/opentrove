/**
 * Account journeys: 1-click demo sign-in, the Post Ad wizard's dynamic
 * category attribute schema, the Zustand-persisted draft, and the account
 * settings page (MCP connect card + currency preferences).
 */
import { expect, test } from "@playwright/test";

import { collectPageErrors, demoSignIn } from "./helpers";

test.describe("Auth, Post wizard & profile", () => {
  test("demo login as Elena redirects cleanly to the signed-in storefront", async ({ page }) => {
    const getErrors = collectPageErrors(page);
    await demoSignIn(page, "Elena (SF)");
    await expect(page).toHaveURL(/\/explore$/);
    // Signed-in header state.
    await expect(page.getByLabel("App settings")).toBeVisible();
    expect(getErrors()).toEqual([]);
  });

  test("post wizard switches Electronics -> Vehicles and renders Year/Transmission fields", async ({
    page,
  }) => {
    await demoSignIn(page, "Elena (SF)");
    await page.goto("/post");
    await expect(page.locator("#wizard-category")).toBeVisible();

    // Electronics schema renders the Brand attribute.
    await page.locator("#wizard-category").click();
    await page.getByRole("option", { name: "Electronics" }).click();
    await expect(page.locator("#attr-brand")).toBeVisible();
    await expect(page.locator("#attr-transmission")).toHaveCount(0);

    // Vehicles schema swaps in the dynamic Year / Transmission fields.
    await page.locator("#wizard-category").click();
    await page.getByRole("option", { name: "Vehicles" }).click();
    await expect(page.locator("#attr-year")).toBeVisible();
    await expect(page.locator("#attr-transmission")).toBeVisible();
    await expect(page.locator("#attr-brand")).toHaveCount(0);
  });

  test("the wizard draft survives a page reload (Zustand persist)", async ({ page }) => {
    await demoSignIn(page, "Elena (SF)");
    await page.goto("/post");
    // Fill step 1 and commit it with Continue — the draft store persists on
    // step submission and resumes the wizard exactly where it was.
    await page.locator("#wizard-title").fill("E2E draft persistence check — ThinkPad T14");
    await page.locator("#wizard-category").click();
    await page.getByRole("option", { name: "Electronics" }).click();
    await page.locator("#attr-brand").fill("Apple");
    await page.locator("#wizard-location").click();
    await page.getByRole("option", { name: "San Francisco" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Photos", { exact: true })).toBeVisible();

    await page.reload();
    // The wizard resumes at step 2 from the persisted draft.
    await expect(page.getByText("Photos", { exact: true })).toBeVisible({ timeout: 30_000 });
    const stored = await page.evaluate(() =>
      window.localStorage.getItem("opentrove-draft-listing"),
    );
    expect(stored).toContain("E2E draft persistence check — ThinkPad T14");
    // Reset the draft so later runs start clean.
    await page.evaluate(() => window.localStorage.removeItem("opentrove-draft-listing"));
  });

  test("settings loads the MCP connect card and currency preferences", async ({ page }) => {
    const getErrors = collectPageErrors(page);
    await demoSignIn(page, "Elena (SF)");
    await page.goto("/settings");

    await expect(page.getByText("Connect AI Agents (MCP)")).toBeVisible();
    await expect(page.getByText(/Currency|Display currency/i).first()).toBeVisible();
    expect(getErrors()).toEqual([]);
  });
});
