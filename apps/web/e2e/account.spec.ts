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
    await expect(page).toHaveURL(/\/$/);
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
    const headline = page.locator("#wizard-title");
    await expect(headline).toBeVisible();
    await headline.fill("E2E draft persistence check — Lenovo ThinkPad T14");
    await page.reload();
    await expect(page.locator("#wizard-title")).toHaveValue(
      "E2E draft persistence check — Lenovo ThinkPad T14",
    );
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
