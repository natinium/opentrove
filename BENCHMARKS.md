# OpenTrove Benchmarks

**Every number in this file is a real measurement.** Nothing is estimated,
extrapolated, or copied from another project. Each section lists the exact
command that produced it, so you can re-run everything yourself.

Measured: **2026-12-19** (database + trust against Neon `dev`; HTTP + vitals against the live production URLs after cutover) · [Reproduction](#reproduce) · Harness:
[`packages/db/src/benchmark.ts`](packages/db/src/benchmark.ts),
[`apps/web/scripts/bench-http.ts`](apps/web/scripts/bench-http.ts),
[`apps/web/scripts/bench-vitals.mjs`](apps/web/scripts/bench-vitals.mjs)

## Environment

|                  |                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| Database         | Neon Postgres **18.7** (`fc890652`), `dev` branch, us-east-2 pooled endpoint                           |
| DB transport     | `@neondatabase/serverless` — HTTPS/WSS **port 443 only** (no outbound 5432 in the harness environment) |
| App runtime      | Next.js 16.5.1 (Turbopack build) on Vercel serverless, Fluid Compute                                   |
| Benchmark client | Node v24, headless Chromium 161 (Playwright)                                                           |
| Corpus           | 1,000 deterministic synthetic listings (`BENCH-…` public ids) + 12 seeded prototype listings           |

Three transports are reported where it matters:

- **client** — one query per HTTPS round trip from the benchmark host to Neon
  (what a serverless function without Fluid pooling experiences per call);
- **server** — 50 executions timed inside Postgres by a `pg_temp` PL/pgSQL
  loop over a single session (pure execution latency, zero network);
- **explain** — `EXPLAIN (ANALYZE, FORMAT JSON)` execution time.

## 1 · Database & search at 1,000-listing scale

Corpus: 1,000 synthetic listings seeded into the `dev` branch (`BENCH-0001` …
`BENCH-1000`, seeded brands/categories/attributes, ~40% titled "sealed" so
the FTS scenario scans a real subset). 50 iterations per scenario.

| Scenario                                        | Query                                                                                     | Matched | Client p50 | Client p95 |  Server p50 |  Server p95 | EXPLAIN exec |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- | ------: | ---------: | ---------: | ----------: | ----------: | -----------: |
| Exact full-text (`tsvector` + GIN)              | `search_vector @@ websearch_to_tsquery('english', 'sealed')`, `ts_rank` order, LIMIT 20   |      20 |  222.91 ms |  224.27 ms | **0.30 ms** | **0.39 ms** |     0.425 ms |
| Typo-recovery fuzzy (`pg_trgm`)                 | `greatest(similarity(title,'Makbook Pro'), word_similarity('Makbook Pro', title)) > 0.25` |      20 |  228.87 ms |  232.47 ms | **6.15 ms** | **6.63 ms** |     6.676 ms |
| JSONB attribute filter + keyset cursor (page 2) | `attributes->>'brand' = 'Sony' AND (featured, created_at, id) < cursor`                   |      20 |  222.74 ms |  223.27 ms | **0.20 ms** | **0.26 ms** |     0.350 ms |

**Reading the numbers.** The ~220 ms client latency is the HTTPS round trip
between the benchmark host and Neon us-east-2 — it is _not_ query cost. Inside
Postgres, the exact-match FTS page renders in ~0.3 ms and the JSONB attribute
filter with keyset pagination in ~0.2 ms even across 1,000+ rows; the trigram
fuzzy scan ("Makbook" → "MacBook Pro") costs ~6.2 ms because it scores every
candidate title, and it still returns the correct result at P95 ≈ 6.6 ms.
Indexes used: `idx_listings_search_vec` (GIN, tsvector),
`idx_listings_title_trgm` (GIN, `gin_trgm_ops`), `idx_listings_feed`.

Cleanup: all 1,000 `BENCH-…` rows were deleted after the run (`dev` stays at
its 29-row curated state).

## 2 · Trust engine adversarial benchmark

50 labeled listings — 25 adversarial (scam keywords, aggressive-discount
signals, ≥65 % below category median, duplicate titles of real ads) and 25
realistic legitimate ads — scored through the **production** pipeline
(`assessListingRisk`, including its two live DB lookups: category median
price and `pg_trgm` duplicate scan). Flag threshold: `riskScore < 50`.

| Metric                              |     Value |
| ----------------------------------- | --------: |
| True positives (scams flagged)      |   22 / 25 |
| False positives (legit ads flagged) |    0 / 25 |
| False negatives (scams passed)      |    3 / 25 |
| True negatives                      |   25 / 25 |
| **Precision**                       | **1.000** |
| **Recall**                          | **0.880** |
| **F1**                              | **0.936** |
| **Flagged accuracy**                | **0.940** |
| Average evaluation latency          | 444.07 ms |
| P95 evaluation latency              | 445.55 ms |

The default keyword set ("wire transfer", "western union", "whatsapp only",
"90 % off", "wire only", "off-platform") plus the price-anomaly guard and the
0.75 duplicate-similarity threshold catch wire-transfer/western-union style
scams with zero false positives; the three missed cases relied on keyword
patterns outside the default list ("gift cards", "no returns", "urgent"),
which operators extend via `trustEnginePlugin({ scamKeywords: [...] })`. The
latency is dominated by the two sequential HTTPS DB round trips from the
benchmark host — server-side, the median lookup and trigram scan together
cost single-digit milliseconds (see §1).

## 3 · HTTP / serverless endpoints

25 sequential requests per endpoint against **`https://opentrove-web.vercel.app`**
and **`https://opentrove-docs.vercel.app`** (Vercel production, Fluid
Compute, Neon production branch), measured after the launch cutover:

| Endpoint                                        | Status |    p50 |    p95 | Payload |
| ----------------------------------------------- | ------ | -----: | -----: | ------: |
| `GET /` (storefront SSR)                        | 200    |  12 ms |  26 ms |   36 KB |
| `GET /explore` (feed, Phase 9A)                 | 200    |  10 ms |  20 ms |   41 KB |
| `GET /admin` (session, ops shell)               | 200    | 657 ms | 753 ms |  102 KB |
| `GET /api/v1/health` (DB round trip)            | 200    | 256 ms | 278 ms |   154 B |
| `GET /api/v1/listings?q=Makbook` (fuzzy search) | 200    | 257 ms | 269 ms |  1.2 KB |
| `GET /api/v1/openapi.json`                      | 200    |  11 ms |  16 ms |   64 KB |
| `GET /brand`                                    | 200    |  11 ms |  22 ms |   76 KB |
| `POST /api/mcp` `tools/list` (25 tools)         | 200    | 306 ms | 317 ms | 12.6 KB |
| docs `GET /` (landing)                          | 200    |  11 ms |  40 ms |   31 KB |
| docs `GET /docs` (portal shell)                 | 200    |  69 ms | 146 ms |  107 KB |
| docs `GET /docs/integrations/mcp-server`        | 200    |  64 ms |  72 ms |  141 KB |
| docs `GET /llms.txt`                            | 200    |  20 ms |  54 ms |    8 KB |
| docs `GET /llms-full.txt` (full corpus)         | 200    |  89 ms | 164 ms |  7.3 MB |

The DB-touching endpoints carry one Neon HTTPS round trip each (~130 ms
`dbLatencyMs` reported by `/api/v1/health`); static and prerendered surfaces
(storefront shell, OpenAPI artifact, `/llms.txt`) answer in the 11-20 ms
edge range. For reference, the pre-cutover preview run measured the same
endpoints within noise of these numbers (dev-branch DB).

Live artifact counts harvested during the same run: OpenAPI **3.1.0** with
**43 paths** (Phase 9C added the webhook delivery ledger, retry, similar
listings, assignment, and attribute-impact endpoints), MCP **25 tools** (12
user + 11 admin + 2 plugin) and **5 resources**, `pg_trgm` extension
present, DB healthy.

> Phase 9C refresh (2026-12-22): the table above keeps the 2026-12-19
> production measurements; the `/explore`, `/admin (session)` rows and the
> 43-path count come from the post-9C preview run
> (`opentrove-web-git-dev-natinium.vercel.app`, 25 iterations, admin demo
> session) — `/explore` answers from the edge in ~10 ms and the ops shell
> renders in ~660 ms on a cold serverless invocation.

## 4 · Web vitals (headless Chromium)

Official `web-vitals` metrics injected per load, 3 samples per page,
1366x900 viewport, `networkidle` + 1.5 s settle, against **production**:

| Page           | FCP (3 samples)    | LCP (3 samples)    |     TTFB | CLS                |
| -------------- | ------------------ | ------------------ | -------: | ------------------ |
| Storefront `/` | 112 / 144 / 368 ms | 288 / 384 / 584 ms | 23-28 ms | no shifts observed |
| Docs `/docs`   | 216 / 244 / 452 ms | 216 / 244 / 452 ms | 23-26 ms | no shifts observed |
| Feed `/explore` (9C preview) | 136 / 152 / 160 ms | 328 / 348 / 372 ms | 22-30 ms | no shifts observed |

All samples sit comfortably inside the "good" thresholds (FCP < 1.8 s,
LCP < 2.5 s, CLS < 0.1); the slowest sample of each set is a cold-start
sample.

## 5 · Build output & project size

| Metric                                       | Value                                                               |
| -------------------------------------------- | ------------------------------------------------------------------- |
| Web client JS chunks (`.next/static/chunks`) | **2.47 MB** across 59 files                                         |
| Docs client JS chunks                        | 3.6 MB across 287 files                                             |
| Web route inventory                          | 26 page routes + 57 API routes (Next 16 app router)                 |
| Automated tests                              | 275 Vitest cases (44 files) + 39 Playwright E2E journeys             |
| OpenAPI surface                              | 43 paths / 35 schemas (OpenAPI 3.1)                                 |
| MCP surface                                  | 25 tools / 5 resources, Streamable HTTP + stdio transports          |
| Docs corpus                                  | 11 MDX guides + 57 generated OpenAPI operation pages                |

> Build-output rows refreshed 2026-12-22 after Phase 9C (built on Next
> 16.5.1 Turbopack with zero DB access — dynamic pages stayed dynamic).
> **Chart migration diff:** `chart.js` + `react-chartjs-2` are GONE from
> the dependency tree and **zero chart.js references remain in the client
> chunks** (grep-verified against the build); `@tanstack/charts@1.5.1`
> (d3-shape based, SVG-only) replaced them while the web client payload
> stayed flat — 2.5 MB / 50 files after Phase 9A → 2.47 MB / 59 files
> after 9C even though the ops plane gained four admin pages, the
> delivery-ledger surfaces, and four new API endpoints. Latency and
> vitals rows above remain the 2026-12-19 production measurements.

## Reproduce

```bash
# 1. Database & trust-engine benchmarks (writes /tmp/opentrove-bench-db.json)
pnpm bench:db

# 2. HTTP/serverless endpoints (set the deployed targets first)
BENCH_WEB_URL=https://opentrove-web.vercel.app \
BENCH_DOCS_URL=https://opentrove-docs.vercel.app \
pnpm bench:http

# 3. Web vitals (headless Chromium)
BENCH_WEB_URL=https://opentrove-web.vercel.app \
BENCH_DOCS_URL=https://opentrove-docs.vercel.app \
pnpm --filter web exec node scripts/bench-vitals.mjs
```

The database benchmark is fully deterministic (seeded corpus, fixed PRNG,
fixed iteration counts) and cleans up after itself; the HTTP and vitals
benchmarks measure whatever target you point them at, so re-running them
after a deploy is the intended workflow.
