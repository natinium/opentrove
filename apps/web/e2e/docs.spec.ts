/**
 * Docs portal & AI endpoints: every public docs surface answers 200 with a
 * clean console, and the Fumadocs search API resolves queries.
 */
import { expect, test } from "@playwright/test";

import { DOCS_BASE_URL } from "../playwright.config";
import { collectPageErrors } from "./helpers";

const DOCS_ROUTES = [
  "/",
  "/docs",
  "/docs/integrations/mcp-server",
  "/docs/api-reference",
  "/llms.txt",
  "/llms-full.txt",
];

test.describe("Docs & AI endpoints", () => {
  for (const route of DOCS_ROUTES) {
    test(`GET ${route} returns 200 on the docs portal`, async ({ request }) => {
      const response = await request.get(`${DOCS_BASE_URL}${route}`);
      expect(response.status()).toBe(200);
      if (route.endsWith(".txt")) {
        expect(response.headers()["content-type"]).toContain("text/plain");
        expect((await response.text()).length).toBeGreaterThan(100);
      }
    });
  }

  test("docs search API resolves 'mcp'", async ({ request }) => {
    const response = await request.get(`${DOCS_BASE_URL}/api/search?query=mcp`);
    expect(response.status()).toBe(200);
    expect(JSON.stringify(await response.json())).toContain("MCP");
  });

  test("the docs portal renders with zero console errors", async ({ page }) => {
    const getErrors = collectPageErrors(page);
    await page.goto(`${DOCS_BASE_URL}/docs`);
    await expect(page.locator("body")).toContainText(/API Reference|Guides|Introduction/i);
    expect(getErrors()).toEqual([]);
  });
});
