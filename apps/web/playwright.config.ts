/**
 * Playwright E2E config for the OpenTrove storefront + admin plane.
 *
 * The suite runs against a DEPLOYED target by default (Vercel preview or
 * production); point the two base URLs at whatever you want to exercise:
 *
 *   PLAYWRIGHT_BASE_URL=https://opentrove-web.vercel.app \
 *   PLAYWRIGHT_DOCS_BASE_URL=https://opentrove-docs.vercel.app \
 *   pnpm --filter web test:e2e
 *
 * A single worker keeps journey tests deterministic against the shared
 * seeded database (announcement publish/restore mutates display state and
 * restores it at the end of the run).
 */
import { defineConfig, devices } from "@playwright/test";

export const WEB_BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
export const DOCS_BASE_URL = process.env.PLAYWRIGHT_DOCS_BASE_URL ?? "http://127.0.0.1:3001";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: WEB_BASE_URL,
    trace: "retain-on-failure",
    actionTimeout: 20_000,
    navigationTimeout: 40_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
