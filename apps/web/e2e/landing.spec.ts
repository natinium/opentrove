/**
 * Product landing page journeys (Phase 9A): hero + preview artifact,
 * proof strip, code tabs, benchmarks, comparison, deploy CTA, the legacy
 * `/` → `/explore` 308 redirect, theme toggle, mobile reflow, 404
 * boundary, skip link, and zero console errors.
 */
import { expect, test } from "@playwright/test";

import { collectPageErrors } from "./helpers";

test.describe("Landing page", () => {
  test("hero renders headline, CTAs, agent chips, and the seeded HeroPreview", async ({ page }) => {
    const getErrors = collectPageErrors(page);
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("trust as infrastructure");
    await expect(page.getByRole("link", { name: /Explore the Live Demo/i })).toHaveAttribute(
      "href",
      "/explore",
    );
    await expect(page.getByRole("link", { name: /Deploy in Five Minutes/i })).toBeVisible();

    // Agent-literate chips
    await expect(page.getByRole("link", { name: "llms.txt" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /MCP Server/i }).first()).toBeVisible();

    // HeroPreview: real listing cards from the seed (>=3 rendered of 9).
    // Scoped to the main landmark: Next's partial-prefetch container can
    // transiently hold a second detached copy during hydration.
    const preview = page.locator("#main-content").getByTestId("hero-preview");
    await expect(preview).toBeVisible();
    await expect(preview.getByTestId("listing-card").first()).toBeVisible();
    const cardCount = await preview.getByTestId("listing-card").count();
    expect(cardCount).toBeGreaterThanOrEqual(3);
    await expect(preview.getByText(/MacBook Pro M4 Max/)).toBeVisible();

    expect(getErrors()).toEqual([]);
  });

  test("proof strip and benchmarks show the measured numbers", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("0.30 ms").first()).toBeVisible();
    await expect(page.getByText("94%").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /Measured, not claimed/i })).toBeVisible();
    await expect(page.getByText("pnpm bench").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /BENCHMARKS\.md/i })).toBeVisible();
  });

  test("code tabs switch and show a copy affordance", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: /MCP Client/i }).click();
    await expect(page.locator('pre code:has-text("mcpServers")')).toBeVisible();
    await page.getByRole("tab", { name: /SDK/i }).click();
    await expect(page.locator('pre code:has-text("createOpenTroveClient")')).toBeVisible();
    await expect(page.getByRole("button", { name: /^Copy /i }).first()).toBeVisible();
  });

  test("comparison table and deploy terminal render", async ({ page }) => {
    await page.goto("/");
    const table = page.getByRole("table");
    await expect(table).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "OpenTrove" })).toBeVisible();
    await expect(
      page.getByText(/git clone https:\/\/github\.com\/natinium\/opentrove\.git/),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Try Admin Ops/i })).toBeVisible();
  });

  test("'Explore the Live Demo' navigates to /explore", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /Explore the Live Demo/i }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.getByTestId("listing-card").first()).toBeVisible();
  });

  test("legacy /?q=Makbook 308-redirects to /explore?q=Makbook and shows AD-4821", async ({
    page,
    request,
  }) => {
    // Raw check: no redirect-following → assert the permanent 308 + Location.
    const raw = await request.get("/?q=Makbook", { maxRedirects: 0 });
    expect(raw.status()).toBe(308);
    expect(raw.headers().location).toContain("/explore?q=Makbook");

    // Browser check: the redirect lands on the feed and renders the seed hit.
    await page.goto("/?q=Makbook");
    await expect(page).toHaveURL(/\/explore\?q=Makbook$/);
    await expect(page.getByText("MacBook Pro M4 Max").first()).toBeVisible();
  });

  test("bare / and marketing params stay on the landing page", async ({ page }) => {
    await page.goto("/?utm_source=hn");
    await expect(page).toHaveURL(/\/\?utm_source=hn$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("trust as infrastructure");
  });

  test("skip-to-content link is the first focusable element", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    // Focus moves into the main landmark content.
    await expect(page.locator("#main-content")).toBeInViewport();
  });

  test("theme toggle works on the landing page", async ({ page }) => {
    await page.goto("/");
    const root = page.locator("html");
    const startedDark = await root.evaluate((element) => element.classList.contains("dark"));
    await page
      .getByRole("button", { name: /Switch to (light|dark) theme/ })
      .first()
      .click();
    await expect(root).toHaveClass(startedDark ? /^(?!.*\bdark\b).*$/ : /dark/);
  });

  test("mobile 375px viewport shows the landing without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeVisible();
  });

  test("unknown routes render the branded not-found boundary", async ({ page }) => {
    // Navigating to an unknown route always logs the browser's own 404
    // resource error — allowlist it and assert nothing else breaks.
    const getErrors = collectPageErrors(page, [/status of 404/]);
    await page.goto("/non-existent-route-99");
    await expect(page.getByText(/drifted out of orbit/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /Explore the marketplace/i })).toBeVisible();
    expect(getErrors()).toEqual([]);
  });
});
