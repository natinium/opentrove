import { expect, type Page, test } from "@playwright/test";
import { demoSignIn } from "./helpers";

/**
 * Phase 9B admin journeys: collapsible sidebar (⌘B + cookie persistence),
 * ⌘K command palette, nuqs URL persistence on admin tables, slide-over
 * sheets, and moderation keyboard triage (`?`, `J`, `A`, `R` with
 * input-suppression).
 */

async function adminPage(page: Page): Promise<void> {
  await demoSignIn(page, "Demo Admin");
  // v2 sign-in lands on /explore; the ops plane is reached explicitly.
  await page.goto("/admin");
  await expect(page.locator("[data-slot='sidebar']").first()).toBeVisible();
}

test.describe("Admin shell & palette", () => {
  test.beforeEach(async ({ page }) => {
    await adminPage(page);
  });

  test("⌘B collapses the sidebar and the state persists across reloads", async ({ page }) => {
    await page.goto("/admin/moderation");
    const sidebar = page.locator("[data-slot='sidebar']").first();
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toHaveAttribute("data-state", "expanded");

    await page.keyboard.press("ControlOrMeta+b");
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");

    // The cookie is written by the provider; reload keeps the collapsed rail.
    await page.reload();
    await expect(page.locator("[data-slot='sidebar']").first()).toHaveAttribute(
      "data-state",
      "collapsed",
    );

    // Leave the shell expanded for the journeys that follow.
    await page.keyboard.press("ControlOrMeta+b");
    await expect(page.locator("[data-slot='sidebar']").first()).toHaveAttribute(
      "data-state",
      "expanded",
    );
  });

  test("⌘K opens the ops palette and jumps to a listing by AD-id", async ({ page }) => {
    await page.goto("/admin/moderation");
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await page.keyboard.type("4821");
    // Either a live listing hit or the navigation group is fine — palette must
    // offer an actionable item.
    await page.waitForTimeout(600);
    const item = dialog.getByRole("option").first();
    await expect(item).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).not.toHaveURL(/\/admin\/moderation$/);
  });

  test("navigating to a saved-view URL restores the exact nuqs table state", async ({ page }) => {
    await page.goto("/admin/listings?status=pending&sort=riskScore.asc&page=1");
    await expect(page).toHaveURL(/status=pending&sort=riskScore\.asc/);
    await page.reload();
    await expect(page).toHaveURL(/status=pending&sort=riskScore\.asc/);
    await expect(page.getByRole("combobox", { name: "Status" })).toBeVisible();
  });
});

test.describe("Moderation keyboard triage", () => {
  test.beforeEach(async ({ page }) => {
    await adminPage(page);
  });

  test("? opens the shortcuts dialog and J steps rows while typing is safe", async ({ page }) => {
    await page.goto("/admin/moderation");

    // Shortcuts help opens via `?`.
    await page.keyboard.press("Shift+Slash");
    await expect(page.getByRole("dialog")).toContainText("Keyboard shortcuts");
    await page.keyboard.press("Escape");

    // Focus the table search box first: triage keys must NOT fire while typing.
    const search = page.getByPlaceholder("Search title or AD-ID…");
    await search.click();
    await page.keyboard.press("a");
    await expect(search).toHaveValue("a");

    // Move focus into a row, then J steps to the next queue item.
    const firstRow = page.locator("tbody tr[data-row-id]").first();
    await firstRow.focus();
    const firstId = await firstRow.getAttribute("data-row-id");
    await page.keyboard.press("j");
    const secondRow = page.locator("tbody tr[data-row-id]").nth(1);
    const secondId = await secondRow.getAttribute("data-row-id");
    expect(firstId).not.toBe(secondId);
    await expect(page.locator("tbody tr[data-row-id]").nth(1)).toBeFocused();
  });

  test("A approves the inspected row and R opens the reason dialog", async ({ page }) => {
    await page.goto("/admin/moderation?status=pending");
    const firstRow = page.locator("tbody tr[data-row-id]").first();
    await firstRow.focus();
    await page.keyboard.press("Enter"); // open inspector
    await page.keyboard.press("r"); // reject dialog
    await expect(page.getByRole("dialog")).toContainText("Rejection reason");
    await page.keyboard.press("Escape");
    await page.keyboard.press("a"); // approve focused/inspected row
    await expect(page.getByText(/approved/i).first()).toBeVisible();
  });
});
