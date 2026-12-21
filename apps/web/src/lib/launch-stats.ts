/**
 * Landing-page benchmark constants — every value here is a REAL measurement
 * quoted from `BENCHMARKS.md` (measured 2026-12-19). Do not edit a number
 * here without editing `BENCHMARKS.md` and vice versa: the
 * `launch-stats.test.ts` drift-guard parses `BENCHMARKS.md` and fails CI if
 * the landing page ever drifts from the measured truth.
 */

export const LAUNCH_STATS = {
  /** Exact FTS (`tsvector` + GIN) server-side P50 latency, ms (BENCHMARKS §1). */
  ftsP50Ms: 0.3,
  /** Exact FTS server-side P95 latency, ms (BENCHMARKS §1). */
  ftsP95Ms: 0.39,
  /** `pg_trgm` typo-recovery server-side P50, ms (BENCHMARKS §1). */
  trigramP50Ms: 6.15,
  /** JSONB attribute filter + keyset cursor server-side P50, ms (BENCHMARKS §1). */
  jsonbKeysetP50Ms: 0.2,
  /** Trust engine precision on the 50-listing adversarial set (BENCHMARKS §2). */
  trustPrecision: 1.0,
  /** Trust engine recall (BENCHMARKS §2). */
  trustRecall: 0.88,
  /** Trust engine flagged accuracy = (TP + TN) / flagged population share… kept as published: 0.940 (BENCHMARKS §2). */
  trustFlaggedAccuracy: 0.94,
  /** Storefront SSR P50 latency, ms (BENCHMARKS §3, `GET /`). */
  storefrontP50Ms: 12,
  /** Storefront CLS: no shifts observed across all samples (BENCHMARKS §4). */
  storefrontCls: 0,
  /** Vitest unit + integration tests (BENCHMARKS §5, refreshed 2026-12-21). */
  vitestTests: 234,
  /** Playwright E2E journeys (BENCHMARKS §5, refreshed 2026-12-21). */
  e2eTests: 33,
  /** OpenAPI 3.1 paths exposed by the REST API (BENCHMARKS §3 artifacts). */
  openApiPaths: 39,
  /** MCP tools (12 user + 11 admin + 2 plugin) (BENCHMARKS §3 artifacts). */
  mcpTools: 25,
  /** MCP resources (`opentrove://` URIs). */
  mcpResources: 5,
  /** License. */
  license: "MIT",
  /** Benchmark measurement date (BENCHMARKS.md header). */
  measuredOn: "2026-12-19",
} as const;

export type LaunchStats = typeof LAUNCH_STATS;
