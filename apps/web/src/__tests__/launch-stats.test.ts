import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { LAUNCH_STATS } from "@/lib/launch-stats";

/**
 * Drift-guard: every benchmark constant rendered on the landing page must
 * equal the published measurement in `BENCHMARKS.md`. If this test fails,
 * someone changed one side without the other — the landing cannot lie.
 */
function readBenchmarks(): string {
  // tests run per-workspace; BENCHMARKS.md lives at the repo root
  const candidates = [
    resolve(import.meta.dirname, "../../../../BENCHMARKS.md"),
    resolve(process.cwd(), "BENCHMARKS.md"),
    resolve(process.cwd(), "../../BENCHMARKS.md"),
  ];
  for (const path of candidates) {
    try {
      return readFileSync(path, "utf8");
    } catch {}
  }
  throw new Error(`BENCHMARKS.md not found; tried:\n${candidates.join("\n")}`);
}

describe("launch-stats drift guard vs BENCHMARKS.md", () => {
  const markdown = readBenchmarks();

  it("quotes the exact FTS server-side p50/p95 (0.30 ms / 0.39 ms)", () => {
    expect(markdown).toContain("**0.30 ms**");
    expect(markdown).toContain("**0.39 ms**");
    expect(LAUNCH_STATS.ftsP50Ms).toBe(0.3);
    expect(LAUNCH_STATS.ftsP95Ms).toBe(0.39);
  });

  it("quotes the trigram typo-recovery p50 (6.15 ms)", () => {
    expect(markdown).toContain("**6.15 ms**");
    expect(LAUNCH_STATS.trigramP50Ms).toBe(6.15);
  });

  it("quotes the JSONB attribute + keyset p50 (0.20 ms)", () => {
    expect(markdown).toContain("**0.20 ms**");
    expect(LAUNCH_STATS.jsonbKeysetP50Ms).toBe(0.2);
  });

  it("quotes trust precision 1.000, recall 0.880, flagged accuracy 0.940", () => {
    expect(markdown).toContain("**1.000**");
    expect(markdown).toContain("**0.880**");
    expect(markdown).toContain("**0.940**");
    expect(LAUNCH_STATS.trustPrecision).toBe(1);
    expect(LAUNCH_STATS.trustRecall).toBe(0.88);
    expect(LAUNCH_STATS.trustFlaggedAccuracy).toBe(0.94);
  });

  it("quotes the storefront SSR p50 of 12 ms", () => {
    expect(markdown).toMatch(/\|\s*12 ms\s*\|/);
    expect(LAUNCH_STATS.storefrontP50Ms).toBe(12);
  });

  it("quotes the measured date 2026-12-19", () => {
    expect(markdown).toContain("2026-12-19");
    expect(LAUNCH_STATS.measuredOn).toBe("2026-12-19");
  });

  it("quotes the live artifact counts: 43 OpenAPI paths, 25 MCP tools, 5 resources", () => {
    expect(markdown).toContain("**43 paths**");
    expect(markdown).toContain("**25 tools**");
    expect(LAUNCH_STATS.openApiPaths).toBe(43);
    expect(LAUNCH_STATS.mcpTools).toBe(25);
    expect(LAUNCH_STATS.mcpResources).toBe(5);
  });

  it("keeps the test counts in sync with the BENCHMARKS.md build-output row", () => {
    const row = markdown.match(
      /\|\s*Automated tests\s*\|\s*(\d+) Vitest cases \(44 files\) \+ (\d+) Playwright E2E journeys\s*\|/,
    );
    expect(row, "BENCHMARKS.md §5 must publish the test counts").toBeTruthy();
    const [, vitest, e2e] = row as unknown as [string, string, string];
    expect(LAUNCH_STATS.vitestTests).toBe(Number(vitest));
    expect(LAUNCH_STATS.e2eTests).toBe(Number(e2e));
  });

  it("keeps the MIT license claim in sync", () => {
    expect(LAUNCH_STATS.license).toBe("MIT");
  });
});
