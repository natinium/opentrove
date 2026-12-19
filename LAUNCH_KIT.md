# OpenTrove Launch Kit

Ready-to-edit drafts for launch day. **Every number below comes from the
measured [BENCHMARKS.md](BENCHMARKS.md) — do not inflate them.** Swap in your
own voice before posting; the drafts are scaffolding, not gospel.

Live links: <https://opentrove-web.vercel.app> ·
<https://opentrove-docs.vercel.app/docs> ·
<https://opentrove-docs.vercel.app/llms.txt> · repo:
`natinium/opentrove` (MIT).

---

## Show HN (title + text)

**Title:**

> Show HN: OpenTrove – Open-source P2P classifieds with hybrid Postgres search and a dual-role MCP server

**Text:**

I built OpenTrove because every option for running a classifieds site is a
bad trade: Osclass is a 2013-era PHP monolith, WordPress classifieds are a
CMS bolt-on, Sharetribe is a $39–299/mo lease on your own business logic,
and cart-first frameworks (Medusa/Saleor) model the wrong shape — classifieds
have trust, conversations, and moderation, not carts and checkouts.

OpenTrove is a Next.js 16 + Neon Postgres monorepo (MIT) with:

- Hybrid search on a free Postgres tier: exact full-text via a generated
  tsvector column plus typo recovery via pg_trgm ("Makbook" finds MacBook
  Pro). Measured at 1,000-listing scale: 0.30 ms exact / 6.15 ms fuzzy
  server-side P50 — no Algolia bill.
- A trust engine scoring every listing (scam keywords, ≥65% price-anomaly
  guard, duplicate-title detection). On 50 labeled adversarial/legit cases:
  precision 1.00, recall 0.88, zero false positives.
- A dual-role MCP server so AI agents can use the platform: 25 role-scoped
  tools (user/admin/plugin) over Streamable HTTP or stdio, plus agent skills.
- An ops control plane with moderation queues, risk inspector, audit logs,
  webhooks, and a visual category-schema builder.
- Docs portal with an interactive OpenAPI reference (39 paths) and
  /llms.txt for AI ingestion.

Everything is measured, not benchmarked-theater — the harness and commands
are in BENCHMARKS.md, and the seed dataset (including a deliberately flagged
scam listing) is idempotent.

Live: https://opentrove-web.vercel.app (1-click demo logins)
Docs: https://opentrove-docs.vercel.app/docs
Source: https://github.com/natinium/opentrove

Happy to answer architecture questions — especially about running ACID
transactions over Neon on Vercel Fluid Compute and the keyset-pagination
edge cases.

**First comment to prepare (post yourself):** the three bugs worth telling —
the @better-auth/api-key default 10-per-24h rate limit, the PgBouncer
session-vs-transaction advisory-lock deadlock, and `word_similarity`
argument order — from CASE_STUDY.md §4.

---

## Reddit — r/typescript

**Title:**

> I built an open-source classifieds platform in TypeScript — the trust engine hits precision 1.00 / recall 0.88 on adversarial scam cases

**Body:**

Repo (MIT): https://github.com/natinium/opentrove — live demo:
https://opentrove-web.vercel.app

TypeScript, end to end, one pnpm + Turborepo monorepo: Next.js 16 App Router
(`cacheComponents`), Drizzle on Neon Postgres 18, Better Auth, and a
JSON-RPC MCP server — all strict mode, Biome-clean, 202 Vitest tests + 22
Playwright E2E journeys.

The part I'm proud of: the plugin engine. Everything is declarative —
`defineOpenTroveConfig` + `OpenTrovePlugin` hooks — and plugins can extend
not just the REST surface but the MCP tool surface for AI agents. The trust
engine is a plugin: scam keywords, price-anomaly guard (≥65% below category
median), pg_trgm duplicate-title detection. I ran 50 labeled cases through
the real pipeline (25 scams, 25 legit): precision 1.000, recall 0.880, F1
0.936, zero false positives on the legit set.

Search is one SQL shape over a generated tsvector column + pg_trgm — exact
matches at 0.30ms server-side P50 at 1k listings, typo recovery at 6.15ms,
and it runs on the free Neon tier. Keyset pagination tuples instead of
OFFSET; the generated column means the search vector can't drift.

Happy to go deep on: Neon + Vercel Fluid pooling (`attachDatabasePool` vs
neon-http trade-offs), `word_similarity` argument order pitfalls, and
why `export const dynamic` is incompatible with `cacheComponents`.

---

## Reddit — r/nextjs

**Title:**

> OpenTrove: a full marketplace + ops admin + MCP server on Next.js 16 cacheComponents (open source, live demo)

**Body:**

Live: https://opentrove-web.vercel.app · source (MIT):
https://github.com/natinium/opentrove

A complete P2P classifieds platform built on the current Next.js stack:

- Next.js 16 App Router with `cacheComponents` + partial prerecting — 13
  static, 4 partial-prerendered, 58 dynamic routes; storefront renders at
  ~11ms p50, FCP ≈150ms, LCP ≈360ms (measured on the deployed site).
- Route groups for three planes: `(market)` storefront, `(account)` post
  wizard/settings, `(admin)` ops control plane behind a server RBAC gate —
  regular users get a 403 screen, admins get a Bento overview with
  Chart.js.
- TanStack Query + Zustand (persisted post-wizard draft), TanStack Form for
  the multi-step wizard with category-specific JSONB attribute fields.
- Better Auth: email + phone OTP, API keys, role gates. 1-click demo
  logins are public on the sign-in page.
- One bug that cost me an evening: `export const dynamic = "force-static"`
  throws a Turbopack route-entry error under `cacheComponents` — sitemaps
  are static by default, drop the export.

The `/llms.txt` and `/llms-full.txt` endpoints are prerendered for AI
ingestion (96ms p50 for the full 7.3MB corpus). 22 Playwright journeys run
against the live deployment — storefront search ("Makbook" → MacBook Pro
via pg_trgm), currency switching to ETB, theme toggle, the admin moderation
queue, and the announcement publisher.

Source: https://github.com/natinium/opentrove

---

## Reddit — r/selfhosted

**Title:**

> Self-host a classifieds site like it's 2026: open source, $0 Neon tier, runs on Postgres 18 full-text + trigram

**Body:**

Source (MIT): https://github.com/natinium/opentrove — demo:
https://opentrove-web.vercel.app

If you've ever looked at Osclass and sighed, or tried to bolt classifieds
onto WordPress, this is the modern alternative: a single repo you can run
free on Vercel + Neon (both free tiers cover a hobby marketplace), or
anywhere Node runs.

- 5-minute setup: Neon project → `db:migrate` + `db:seed` → two Vercel
  imports (`apps/web` + `apps/docs`) → done. README has the exact commands.
- Search is pure Postgres: generated tsvector column + pg_trgm typo
  recovery. No paid search SaaS, no second data store to sync.
- Images go browser → Vercel Blob presigned PUTs — zero image bytes through
  the serverless functions. If you skip Blob storage, the UI renders demo
  photo tiles instead of breaking.
- Admin plane included: moderation queue with risk scores, user/KYC/ban,
  webhooks, audit logs. Your marketplace isn't a demo without moderation.
- Demo logins are 1-click on the sign-in page so you can try the full
  journeys before deploying anything.

Self-hosting notes: it needs a Postgres with `pg_trgm` (Neon has it; any
Postgres 14+ does after `CREATE EXTENSION pg_trgm`), and the seed dataset
is idempotent so you can re-run it safely.

---

## LinkedIn / X

**LinkedIn (~120 words):**

> I spent the last stretch shipping OpenTrove — an open-source (MIT)
> peer-to-peer classifieds platform that runs on $0 infrastructure.
>
> Three things make it different from every Osclass/WordPress/Sharetribe
> path:
>
> 1. Search is pure Postgres 18 — a generated tsvector column plus pg_trgm
> typo recovery. At 1,000 listings: 0.30ms exact / 6.15ms fuzzy server-side
> P50. No Algolia bill.
> 2. A trust engine scores every listing against scam keywords, ≥65% price
> anomalies, and duplicate titles. On 50 adversarial cases: precision 1.00,
> recall 0.88, zero false positives.
> 3. A dual-role MCP server gives AI agents 25 role-scoped tools — guests
> search, sellers manage, admins moderate. The docs portal ships /llms.txt
> so agents self-onboard.
>
> Live demo (1-click logins): https://opentrove-web.vercel.app
> Source: https://github.com/natinium/opentrove
> Docs: https://opentrove-docs.vercel.app/docs
>
> Every number is a real measurement — the benchmark harness is in the repo.

**X thread (3 posts):**

1. I open-sourced a full P2P classifieds platform: Next.js 16 + Neon
   Postgres, trust engine, admin control plane, MCP server for AI agents.
   MIT, runs on $0 tiers. Demo: https://opentrove-web.vercel.app
2. The search story is my favorite: exact FTS at 0.30ms server-side P50,
   typo recovery ("Makbook" → MacBook Pro) at 6.15ms — pure Postgres, no
   search SaaS. Measured, not vibes: BENCHMARKS.md in the repo has the
   harness + commands.
3. The trust engine scores listings against scam keywords, price anomalies,
   and duplicates — precision 1.00 / recall 0.88 on 50 adversarial cases.
   And AI agents get first-class citizenship: 25 MCP tools + /llms.txt.
   Source: https://github.com/natinium/opentrove

---

## Launch-day checklist

- [ ] Re-run `pnpm bench:http` + vitals against **production** URLs and paste
      the fresh numbers into BENCHMARKS.md before posting.
- [ ] Screenshot the storefront (hero + listing grid) and the admin
      moderation queue (AD-4777 risk card) — HN/Reddit posts with real UI
      screenshots outperform links alone.
- [ ] Keep the Show HN comment window free — reply to architecture questions
      with CASE_STUDY.md §4 war stories.
- [ ] After the launch traffic: check Neon consumption (free tier) and
      Vercel function duration in the dashboards.
