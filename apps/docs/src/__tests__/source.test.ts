import { execFileSync, type SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const appRoot = fileURLToPath(new URL("../..", import.meta.url));

interface LoadedPage {
  url: string;
  title?: string;
  description?: string;
}

/**
 * Loads content/docs through the official fumadocs-mdx Node loader in a real
 * Node subprocess (the supported way to run the defineDocs macro outside the
 * Next.js bundler) and returns the discovered pages.
 */
function loadPagesWithNodeLoader(): LoadedPage[] {
  const options: SpawnSyncOptionsWithStringEncoding = {
    cwd: appRoot,
    encoding: "utf8",
  };

  const stdout = execFileSync(process.execPath, ["src/__tests__/load-source.mjs"], options);

  return JSON.parse(stdout) as LoadedPage[];
}

const CONTENT_PAGES = [
  "/docs",
  "/docs/getting-started/quick-start",
  "/docs/getting-started/user-guide",
  "/docs/architecture/overview",
  "/docs/architecture/plugins",
  "/docs/architecture/trust-engine",
  "/docs/admin/operations-guide",
  "/docs/integrations/mcp-server",
  "/docs/integrations/mobile-sdk",
  "/docs/brand/design-system",
];

describe("apps/docs source", () => {
  it("loads the full Phase 7 docs tree via the fumadocs node loader", () => {
    const pages = loadPagesWithNodeLoader();

    expect(pages.length).toBeGreaterThanOrEqual(62);

    for (const url of CONTENT_PAGES) {
      const page = pages.find((entry) => entry.url === url);
      expect(page, `missing docs page ${url}`).toBeDefined();
      expect(page?.title, `page ${url} has no title`).toBeTruthy();
      expect(page?.description?.length ?? 0).toBeGreaterThan(10);
    }
  });

  it("mounts all 55 generated OpenAPI reference pages", () => {
    const pages = loadPagesWithNodeLoader();
    const apiPages = pages.filter((page) => page.url.startsWith("/docs/api-reference/"));

    expect(apiPages.length).toBe(55);
    expect(apiPages.some((page) => page.url.includes("/admin-users-id-revoke-sessions-post"))).toBe(
      true,
    );
  });

  it("keeps every page title unique", () => {
    const pages = loadPagesWithNodeLoader();
    const titles = pages.map((page) => page.title ?? "");
    expect(new Set(titles).size).toBe(titles.length);
  });
});
