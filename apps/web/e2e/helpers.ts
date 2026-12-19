/**
 * Shared E2E helpers: 1-click demo sign-in and strict console/page error
 * tracking so every journey asserts "zero broken console errors".
 */
import { expect, type Page } from "@playwright/test";

/**
 * Signs in through the public 1-click demo buttons on /auth/sign-in and
 * waits until the storefront header renders the signed-in state.
 */
export async function demoSignIn(page: Page, accountLabel: string): Promise<void> {
  await page.goto("/auth/sign-in");
  await page.getByRole("button", { name: accountLabel }).click();
  await expect(page).not.toHaveURL(/\/auth\//, { timeout: 30_000 });
  // Signed-in header shows the App settings button instead of "Sign In".
  await expect(page.getByRole("link", { name: "Sign In" })).toBeHidden({ timeout: 30_000 });
}

/**
 * Attaches console/page error collectors to a page. Returns a function that
 * yields every captured error NOT matching the allowlist, so journeys can
 * assert a clean console. The allowlist covers documented demo-mode noise:
 * the seeded imagery points at a demo CDN that the UI gracefully replaces
 * with a Deep Nebula tile (`listing-card.tsx` onError fallback).
 */
export function collectPageErrors(
  page: Page,
  allowlist: RegExp[] = [/favicon\.ico/i, /_vercel\/insights/i, /cdn\.opentrove\.dev/i],
): () => string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      const location = message.location()?.url ?? "";
      errors.push(`console.error: ${message.text()} [${location}]`);
    }
  });
  return () => errors.filter((error) => !allowlist.some((pattern) => pattern.test(error)));
}
