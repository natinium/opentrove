# OpenTrove — Engineering Case Study

**OpenTrove** is an open-source, plugin-driven peer-to-peer classifieds
platform: a Next.js 16 storefront + ops control plane, a REST API with an
interactive OpenAPI reference, a dual-role MCP server for AI agents, and a
declarative plugin engine — all on a $0 Neon Postgres tier. This writeup
covers the market gap, the architectural decisions and their trade-offs, the
real engineering bugs hit along the way, and the measured results.

Live: [opentrove-web.vercel.app](https://opentrove-web.vercel.app) ·
[docs portal](https://opentrove-docs.vercel.app/docs) ·
[`/llms.txt`](https://opentrove-docs.vercel.app/llms.txt) ·
[benchmarks](BENCHMARKS.md)

---

## 1 · Problem & market gap

Every existing option for running a classifieds site fails on either UX or
DX:

| Option                                    | Why it fails for P2P classifieds                                                                                                                                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Osclass** (PHP, self-hosted)            | 2013-era PHP/MySQL monolith. No typed APIs, no real-time anything, plugin ecosystem is paid and unmaintained. Running it in 2026 means patching an EOL stack.                                                                    |
| **WordPress + classifieds plugins**       | Classifieds is a bolt-on to a CMS: post types crammed into WP core conventions, heavy plugin conflicts, security surface of a CMS plus a marketplace, no transactional integrity story.                                          |
| **Sharetribe** (SaaS)                     | The fastest path to a marketplace — and a $39–299/month lease on your own business logic. No source access, export is a trap, every novel feature is a support ticket.                                                           |
| **Medusa / Saleor** (cart-first commerce) | Architecturally wrong shape: they model **carts, variants, and checkout funnels**, not listings, conversations, trust scores, and moderation queues. Forcing classifieds into a cart model means fighting the framework forever. |

What actually distinguishes classifieds from commerce: a listing is not a
SKU. It has a **trust dimension** (who is selling, is this price a scam), a
**conversation dimension** (chat before any payment), and a **moderation
dimension** (a queue, risk scores, audit trails). No open-source stack
models those natively — so OpenTrove models them natively.

## 2 · Architecture in one picture

```mermaid
graph LR
  subgraph Apps
    WEB[apps/web<br/>Next.js 16 · cacheComponents<br/>storefront + admin + REST v1]
    DOCS[apps/docs<br/>Fumadocs portal<br/>OpenAPI reference · llms.txt]
  end
  subgraph Packages
    CORE[@opentrove/core<br/>config engine · plugins · trust scoring]
    DB[@opentrove/db<br/>Drizzle schema · migrations · seed]
    CLIENT[@opentrove/client<br/>typed SDK]
    MCP[@opentrove/mcp<br/>dual-role JSON-RPC server]
  end
  subgraph Infrastructure
    NEON[(Neon Postgres 18<br/>tsvector + pg_trgm)]
    BLOB[Vercel Blob v2<br/>presigned uploads]
  end

  WEB --> CORE
  WEB --> DB
  WEB --> CLIENT
  MCP --> CORE
  MCP --> DB
  WEB --> MCP
  CORE --> DB
  DB --> NEON
  WEB --> BLOB
```

## 3 · Architectural decisions & trade-offs

### 3.1 A Better-Auth-inspired declarative plugin engine

Everything configurable lives in one `defineOpenTroveConfig({...})` call:
moderation mode, trust-engine thresholds, scam keywords, currency rates,
storage bindings, enabled plugins. Plugins implement an
`OpenTrovePlugin<TOptions>` interface with lifecycle hooks
(`beforeListingCreate`, …), custom REST endpoints, and **MCP tool
contributions** — the announcements plugin ships two agent tools, so enabling
a plugin literally extends the AI surface without touching the MCP server.

**Trade-off.** A hook bus is more machinery than hard-coded branches, and
hook ordering matters. It pays for itself: the trust engine, featured-boost
ledger, webhook fan-out, and announcements are each ~200-line plugins, and
the admin control plane reads the same registry to render its UI — no
parallel hand-written config surface to drift.

### 3.2 Neon `pg` Pool + `attachDatabasePool` over the HTTP driver

OpenTrove talks to Postgres through a plain `pg.Pool` wired with
`attachDatabasePool()` from `@vercel/functions`, keeping the pool warm across
Fluid Compute invocations.

**Why not `neon-http` everywhere?** The HTTP driver is connectionless —
perfect for one-shot reads, but it cannot hold ACID transactions open the
way the platform needs (posting a listing writes the listing, trust-engine
patch, boost ledger row, and webhook event **atomically**). Real transactions
also matter for the admin bulk-moderation endpoints. The cost: a classic pool
against serverless needs the attach hack and discipline about connection
counts — accepted, and validated by the benchmark numbers in
[BENCHMARKS.md](BENCHMARKS.md) (exact-FTS page renders in ~0.3 ms server-side
at 1,000-listing scale).

**Trade-off measured, not vibes:** the benchmark harness itself runs over
`@neondatabase/serverless` (HTTPS/WSS 443) precisely because the dev
environment has no outbound 5432 — the numbers in BENCHMARKS.md are
transport-honest and labeled.

### 3.3 Hybrid search on $0 Postgres vs paid search SaaS

The storefront search is one SQL shape:

```sql
where status = 'approved'
  and (
    search_vector @@ websearch_to_tsquery('english', $q)         -- exact FTS
    or greatest(                                                  -- typo recovery
      similarity(title, $q),
      word_similarity($q, title)
    ) > 0.25
  )
order by ts_rank(search_vector, websearch_to_tsquery('english', $q)) desc
```

- `search_vector` is a **generated stored column** — it can never drift from
  `title` + `description`.
- `word_similarity($q, title)` — argument order is load-bearing (see §4.4).
- Keyset pagination on `(featured, created_at, id)` tuples — no `OFFSET`
  drift, stable under concurrent writes.

**Trade-off.** Algolia/Typesense give you typo tolerance and facets with
better p99 at 10M+ docs — for $50–500/month and a second data store to sync.
At classifieds scale (10³–10⁶ listings) the measured numbers
(0.30 ms server-side exact, 6.2 ms fuzzy, [BENCHMARKS.md](BENCHMARKS.md))
make Postgres the right default; the search service is one module behind
`opentrove.services.search`, so swapping it later is a contained change.

### 3.4 Direct presigned Vercel Blob PUTs — 0 bytes of image through functions

Listing photos never transit a serverless function. The API mints a
presigned Vercel Blob v2 upload token; the browser PUTs directly to Blob;
only the resulting URL is written to `listing_images`. Zero function
bandwidth, zero 4.5 MB body limits, and when `BLOB_READ_WRITE_TOKEN` is
unset (Hobby showcase), the UI falls back to deterministic demo tiles
instead of broken images.

### 3.5 Static-first docs with a generated OpenAPI reference

The OpenAPI 3.1 artifact is **exported at build time from the live route
registry** (`pnpm --filter web openapi:export` → deterministic JSON committed
under `apps/docs/openapi/`), and a Vitest parity test fails CI if the
committed artifact drifts from the routes. `fumadocs-openapi` mounts 52
interactive operation pages from it. The docs portal builds standalone on
Vercel (root `apps/docs`, no database), and `/llms.txt` + `/llms-full.txt`
are prerendered for AI ingestion.

## 4 · Real bugs hit during the build (and their fixes)

War stories, each verified in the codebase today:

1. **Better Auth + `gen_random_uuid()` double-defaults.** With
   `generateId: "uuid"`, Better Auth emits UUIDs in JS while our Postgres
   columns also carried `gen_random_uuid()` defaults — a future insert
   bypassing the ORM would silently diverge ID formats. Fixed by making
   Drizzle the single source of ID truth and aligning the schema.
2. **`@better-auth/api-key` stock rate limit is 10 per 24 h per key.** Any
   scripted SDK/MCP usage burned the budget in minutes. Overridden to a
   120/min per-key window (`fix(auth)`) — verified by the MCP benchmark
   hitting `tools/list` 25× without a 429.
3. **PgBouncer session vs transaction pooling advisory-lock deadlock.** The
   migration/seed guard took an advisory lock over a pooled connection whose
   transactions churned server sessions — the lock ended up owned by a
   different backend than the one releasing it. Fixed by running DDL/locks on
   the **unpooled** direct endpoint (`DATABASE_URL_UNPOOLED`) and keeping the
   pooler for traffic (`drizzle.config.ts` documents the split).
4. **`word_similarity` argument order + keyset `AND/OR` bug.** "Makbook"
   typed as `word_similarity(title, $q)` matched nothing (needle must come
   first), and the keyset tuple condition built with `OR` across levels
   returned duplicated/missed rows. Both fixed in
   `packages/core/src/services/search.ts`; the E2E suite now pins the typo
   journey ("Makbook" → MacBook Pro) so it cannot regress.
5. **Dynamic `/llms.txt` 500s on Vercel.** Route handlers rendering the docs
   corpus were dynamic and cold-started into serverless runtime limits.
   Fixed by prerendering `force-static` handlers over `generateStaticParams`
   — now served from the CDN edge in ~11 ms (measured, [BENCHMARKS.md](BENCHMARKS.md)).
6. **`cacheComponents` forbids `export const dynamic`.** Next 16 route
   segment config collides with Cache Components; the first sitemap build
   failed with a Turbopack route-entry error. Removed the export — sitemaps
   are static by default.
7. **Strict-ESM import cycle in the MCP package.** `index.ts ↔ protocol.ts`
   TDZ-crashed under Turborepo's ESM graph. Split `identity.ts` to break the
   cycle; MCP imports are extension-less so Turbopack resolves them.
8. **Neon pooler + advisory locks (again, in tests).** Vitest parallel
   workers hitting the pooled endpoint intermittently deadlocked the seed
   guard; `ensureDatabaseReady()` serializes setup behind a lock on a dedicated
   client.

## 5 · Dual-role MCP server & agent skills

`@opentrove/mcp` exposes the platform to AI agents over **two transports**
(stateless Streamable HTTP at `/api/mcp`, and a stdio CLI for local
agents) with **role-scoped tool sets**: 12 user tools, 11 admin tools, plus
plugin-contributed tools (announcements ships 2) — 25 total, verified live in
[BENCHMARKS.md](BENCHMARKS.md) — and 5 `opentrove://` resources. Auth is
Better Auth `ot_…` API keys resolved server-side into an actor with
role → tool-set mapping; a guest sees search/read tools, an authenticated
user sees their own listings/conversations, an admin sees the moderation
surface. Nothing admin-flavored is reachable by a user token, structurally.

The [`skills/`](skills) directory ships three agent-skills packs
(`opentrove-user`, `opentrove-admin`, `opentrove-plugin-dev`) with real tool
contracts, so an agent can onboard itself to the platform the same way a
human reads the docs portal.

## 6 · Verified results

Pulled straight from [BENCHMARKS.md](BENCHMARKS.md) (all measured
2026-12-19):

| Area                  | Headline numbers                                                                                                                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search at 1k listings | exact FTS **0.30 ms** server-side P50 (0.39 P95); typo fuzzy **6.15 ms** P50; JSONB attribute + keyset page **0.20 ms** P50                                                                                           |
| Trust engine          | **precision 1.000 · recall 0.880 · F1 0.936** on 50 adversarial/legit cases; 0 false positives                                                                                                                        |
| Serverless endpoints  | storefront `/` **11 ms** p50; fuzzy search API **257 ms** p50 (2 DB hops); MCP `tools/list` **299 ms** p50                                                                                                            |
| AI endpoints          | `/llms.txt` **11 ms** p50; `/llms-full.txt` (7.3 MB corpus) **96 ms** p50                                                                                                                                             |
| Web vitals            | storefront FCP **≈150 ms**, LCP **≈360 ms**; docs FCP/LCP **≈420 ms**; CLS 0                                                                                                                                          |
| Quality gates         | 275 Vitest cases + 39 Playwright E2E journeys, all green; lint + typecheck + build clean                                                                                                                              |
| Phase 9C ops plane    | TanStack charts everywhere (zero Chart.js), webhook delivery ledger + 1-click retry, pg_trgm duplicate clusters, SLA aging + assignment, attribute-impact guard — **43 paths** / 35 schemas, `/explore` **10 ms** p50 |

## 7 · What I'd build next

- **Escrow-ready transactions** with a payment provider adapter behind the
  existing plugin interface (the ledger tables already exist).
- **Vector embeddings column** alongside `tsvector` for semantic
  "similar items near you" — same generated-column pattern.
- **Geospatial radius search** (`PostGIS` on Neon) once listings cross
  ~10⁵, replacing the current location-slug pre-filter.
- **WebSocket chat** instead of polling, on the same Fluid Compute runtime.
