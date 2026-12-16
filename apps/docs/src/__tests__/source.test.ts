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
 * Next.js bundler) and asserts the index page is discovered.
 */
function loadPagesWithNodeLoader(): LoadedPage[] {
  const options: SpawnSyncOptionsWithStringEncoding = {
    cwd: appRoot,
    encoding: "utf8",
  };

  const stdout = execFileSync(process.execPath, ["src/__tests__/load-source.mjs"], options);

  return JSON.parse(stdout) as LoadedPage[];
}

describe("apps/docs source", () => {
  it("loads content/docs/index.mdx cleanly via the fumadocs node loader", () => {
    const pages = loadPagesWithNodeLoader();

    expect(pages.length).toBeGreaterThan(0);

    const index = pages.find((page) => page.url === "/docs");
    expect(index).toBeDefined();
    expect(index?.title).toBe("Introduction to opentrove");
    expect(index?.description).toContain("opentrove");
  });

  it("registers exactly one content page in Phase 1", () => {
    const pages = loadPagesWithNodeLoader();
    expect(pages).toHaveLength(1);
  });
});
