# OpenTrove v2 — Research Findings

> **Status: research pass only — no feature code was modified.**
> Date: **2026-12-21** · Repo audited: `dev` @ `b5bca93` (clean; `main` @ `7324e97` production-synced)
> Companion document: [`V2_UPGRADE_BLUEPRINT.md`](./V2_UPGRADE_BLUEPRINT.md) — the implementation plan built on these findings.

Method in one line: we audited our own tree at commit `b5bca93`, queried the live npm
registry (2026-12-21, incl. tarball inspection of the key packages), fetched official
docs and benchmark repos, and studied six production landing pages. Every version,
date, star count, and API below comes from a source actually fetched during this
pass; anything we could not confirm is marked **NOT VERIFIED**. Benchmark figures are
quoted verbatim from [`BENCHMARKS.md`](./BENCHMARKS.md) (measured 2026-12-19).

---

## 0. Executive summary

1. **The "TanStack Charts trap" resolved itself differently than assumed.** Both `@tanstack/charts` AND `@tanstack/react-charts` are alive at **1.5.1** — two packages of the _same_ new 2026 project (framework-agnostic core + React compat wrapper). The npm registry today contains **zero pre-2026 versions** of either. Install the **core** package; `Chart` imports from `@tanstack/charts/react`. The wrapper `@tanstack/react-charts` states in its own README that it "remains supported for existing applications" while "new applications use the React adapter from `@tanstack/charts/react`". Latest is **1.5.1** (not 2.1.x — those versions don't exist).
2. **`@tanstack/charts@1.5.1` is verified-compatible with our exact stack**: peer `react ^18 || ^19`, `'use client'` entries, **server-rendered accessible SVG** at `initialWidth` (Canvas entry optional), CSS-variable theming (`--ts-chart-1..6` — maps cleanly onto our Tailwind v4 tokens), and **43.2–49.5 kB gzip** in TanStack's own controlled comparison (baseline 2026-10-14) vs Chart.js 45.8–59.6 kB. Caveats: **ESM-only exports**, time/UTC/log scales require adding `d3-scale`, polar marks (pie/donut) behind an opt-in subpath, no dedicated sparkline mark (guide-free host is the documented pattern), stable contract only since 1.0.0 (2026-10-03).
3. **`@tanstack/react-table` v9 is the stable present** — 9.3.3 (2026-12-20), v9.0.0 stable since **2026-08-04**, last v8 release 8.21.3 (2025-04-14). v9 is a breaking features-based API (`useTable` + `tableFeatures({...})`, row-model slots, pinning `start/end`, `sortFn`, per-slice atoms) with a documented `/legacy` bridge. The **official shadcn data-table docs and all three Next-based benchmark dashboards (Kiranism, openstatus, tablecn) are on v9**. We use v8.21.3 inside exactly **one wrapper** (`AdminDataTable`) — a contained migration, not a rewrite.
4. **v1 already standardized on TanStack for forms and data.** Sign-in/sign-up, wizard steps 1–2, settings profile, and the report dialog already use **`@tanstack/react-form` v1**; `@tanstack/react-query` is the data layer everywhere. The raw-`useState` forms are concentrated in **11 admin dialogs + 2 chat composers**. The v2 form work is an admin-plane retrofit with the shadcn `<Field>` pattern — not a repo-wide migration.
5. **nuqs is absent** (verified zero usage). All URL state is hand-rolled: 7 `useSearchParams` consumers, 11 `router.push/replace` writers, one codec (`lib/search-params.ts`, hardcodes the `/` base). Only moderation + inventory tables are URL-synced; users/reports/transactions/audit-logs keep local state. **nuqs 2.10.3 explicitly supports Next 16 `cacheComponents`** (changelog #1334 fixed a stale-URL bug under cacheComponents; CI runs against Next 16.3.6; the server-side `searchParams`-Promise pattern for PPR/streaming is documented).
6. **The `/` coupling is real but bounded: 40 enumerated touch points** (§2.2), concentrated in 10 market components, `lib/search-params.ts`, the sitemap, and 9 e2e `goto("/")` calls. Crucially `next.config.ts` has **no redirects today**, and neither `@opentrove/client` nor `@opentrove/mcp` builds storefront page URLs — the `/` → `/explore` split is mechanically clean.
7. **Chart.js is isolated**: one wrapper (`chart-canvas.tsx`, `chart.js/auto` full bundle) + exactly **4 chart instances on 2 admin routes**; everything else is CSS bars. The migration map is small: area → `lineY`/`areaY`, bar/stacked → `barY` + `stack` transform, doughnut → polar `pie` transform + `radialArc`, KPI sparklines → guide-free host pattern.
8. **Schema gaps confirmed**: no `webhook_deliveries` table (only `deliveriesCount`/`lastDeliveredAt` counters), no SLA/aging timestamp on listings, no saved-views persistence (URL-only today on 2 of 5 tables).
9. **Real v1 numbers to market** (BENCHMARKS.md, measured): exact-FTS server p50 **0.30 ms** (p95 0.39), JSONB+keyset **0.20 ms**, trigram typo recovery **6.15 ms**, trust engine **precision 1.000 / recall 0.880 / flagged accuracy 94.0%**, storefront FCP 112–368 ms / LCP 288–584 ms / CLS 0, **202 Vitest + 22 Playwright** journeys, OpenAPI 3.1 with **39 paths**, MCP **25 tools / 5 resources**, 72 routes (13 static / 58 dynamic / 4 PPR).
10. **Best-in-class references (verified)**: `satnaing/shadcn-admin` 17,408★ (Vite SPA — layout shell only), `Kiranism/next-shadcn-dashboard-starter` 7,401★ (**Next 16.4.6 + Table 9.3.1 + Form 1.33.5 + Query 5.108.2 + nuqs 2.10.3 — our exact target stack**), `openstatusHQ/data-table-filters` 2,297★ (faceted sidebar with SQL counts, slide-over sheets, keyboard nav), `sadmann7/shadcn-table` (tablecn) 6,405★ (URL grammar, pinned columns, filter chips, a11y live regions), **diceui** 2,146★ (shadcn-registry components: Faceted, Action Bar, Timeline, Stat, Query Builder).
11. **Trust-ops patterns**: Stripe Radar (J/K queue triage, assign-to-me, review timeline, related-payment graph), Linear (single-key triage, duplicate merge-into-canonical, saved views with copy-URL), Sharetribe (data-driven facets, login-as-user with persistent banner, cascade-aware ban UX).
12. **Design skills verified**: `nextlevelbuilder/ui-ux-pro-max-skill` is real — **166,212★**, MIT, with chart rules, density dials, and a MASTER.md/tokens.json output format; Anthropic's `frontend-design` skill (anti-"AI-slop" principles); Vercel's guidelines **moved** — `vercel/web-design-guidelines` is 404; successors are `vercel-labs/web-interface-guidelines` (~1.5k★) and `vercel-labs/agent-skills` (36k★, incl. `react-best-practices`, 70 rules).
13. **Landing craft** extracted from better-auth, fumadocs.dev, supabase, linear, cal.com, dub.co — product-as-hero with plausible data, agent-literate blocks (`llms.txt`), real-number proof strips, compare footers, dated changelogs (§4.6).
14. **Small v1 defects found during the audit** (fold into Phase 9A): `sitemap.ts` lists `/listings` and `/sellers`, which have **no index routes** (likely 404 entries); root `package.json` lacks the `test:e2e` script the README documents (it lives only in `apps/web`); the admin shell's static "SLA 99.98%" badge is decorative, not measured.
15. Honest gaps: eBay/Mercari/Facebook trust-ops docs are bot-walled (**NOT VERIFIED**); Linear's full shortcut table is login-walled; diceui changelog version numbers are client-rendered (not verified); openstatus's pinned/sticky columns are not documented (not verified).

---

## 1. How this research was conducted

| Stream         | What was done                                                                                                                                                                                                                                                                                                       | Date       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Codebase audit | Full tree walk of `apps/web`, `apps/docs`, `packages/*`, `e2e/`, CI configs, schema, seed, at `dev` @ `b5bca93`                                                                                                                                                                                                     | 2026-12-21 |
| npm registry   | Live `npm view` for 14 packages + `npm pack` tarball inspection of `@tanstack/charts@1.5.1`, `@tanstack/react-charts@1.5.1`, `@tanstack/react-table@9.3.3`, `@tanstack/table-core@9.3.3`, `@tanstack/react-form@1.33.6`, `nuqs@2.10.3` (exports maps, `.d.ts` entry points, bundled docs/skills, version timelines) | 2026-12-21 |
| Official docs  | tanstack.com (charts/form/query/table via bundled skills), nuqs.47ng.com, ui.shadcn.com (sidebar, command, table, data-table, forms)                                                                                                                                                                                | 2026-12-21 |
| OSS benchmarks | GitHub READMEs + raw sources: shadcn-admin, Kiranism starter, data-table-filters, shadcn-table, diceui (+ live demos logs.run, tablecn.com, shadcn-admin.vercel.app)                                                                                                                                                | 2026-12-21 |
| Trust & safety | Sharetribe help center (listing review, users, login-as), Stripe docs (Radar review, disputes), Linear docs (triage, search, custom views)                                                                                                                                                                          | 2026-12-21 |
| Design skills  | `ui-ux-pro-max-skill` (repo + SKILL.md + charts.csv), `anthropics/skills` frontend-design SKILL.md, `vercel-labs/*`                                                                                                                                                                                                 | 2026-12-21 |
| Landing pages  | better-auth.com, fumadocs.dev, supabase.com, linear.app, cal.com, dub.co                                                                                                                                                                                                                                            | 2026-12-21 |

Rules followed: no fabricated numbers (benchmark values quoted from `BENCHMARKS.md`; versions/dates from the registry; star counts as displayed at fetch time); every recommendation in the Blueprint traces to a finding below.

---

## 2. Part I — Codebase audit (what v1 actually is)

### 2.0 v1 snapshot

| Dimension           | Measured state (dev @ b5bca93)                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes              | 23 pages + 41 API route files (39 OpenAPI paths; 72 total routes in build output: 13 static, 58 dynamic, 4 PPR)                                                                                                                                                                             |
| Tests               | **202 Vitest** (web 74 / docs 9 / core 56 / db 14 / client 16 / mcp 33) + **22 Playwright** e2e journeys (storefront 6, account 4, admin 4, docs 8)                                                                                                                                         |
| DB                  | 19 tables (Drizzle, Neon Postgres 18.7); deterministic seed: 8 users, 6 categories, 5 locations, 12 listings (AD-4821…AD-4777), 2 reports, 5 transactions, 2 webhooks, 4 audit logs, 1 announcement                                                                                         |
| Key deps (apps/web) | `next 16.5.1`, `react 19.3.1`, `tailwindcss 4.3.3`, `chart.js ^4.6.3`, `@tanstack/react-form ^1.33.6`, `@tanstack/react-query ^5.108.7`, `@tanstack/react-table ^8.21.3`, `zod ^4.6.7`, `better-auth ^1.7.30`, `zustand ^5.1.0`, `radix-ui ^1.8.4`, `sonner ^2.0.8`, `lucide-react ^1.92.0` |
| Notable absences    | `nuqs` (zero usage), `cmdk` (zero), any sidebar/command/breadcrumb/Field UI primitives, react-hook-form, server actions, `error.tsx`/`not-found.tsx`/`loading.tsx` files, skip-to-content link                                                                                              |
| Tooling             | Biome 2.6.11 (`lint:ci` = `biome ci .`), commitlint (scope mandatory, from: `repo ci deps core db auth storage web ui admin api client mcp docs skills tests`), husky pre-commit (lint-staged + typecheck), Vitest 5.1.2, Playwright 1.66.1 (workers: 1, against deployed targets)          |

### 2.1 What `/` renders today

`apps/web/src/app/(market)/page.tsx` → `<Suspense>` skeleton + `MarketplaceView`
(components/market/marketplace-view.tsx, `"use client"`), composed of
`HeroBento` + `CategoryRail` + `FilterToolbar` + `ListingGrid` (TanStack Query infinite
→ `GET /api/v1/listings`) + `CompareTray`, filtered via `filtersFromSearchParams()`
from `lib/search-params.ts` (`q, category, location, condition, minPrice, maxPrice,
verifiedOnly, sort, attr_*`). Layout `(market)/layout.tsx` → `StorefrontShell`
(AnnouncementStrip + SiteHeader + footer + lightbox).

### 2.2 The 40-point `/` coupling audit

**Consumer components (12):**

| #   | File                                       | Behavior                                             | Change for v2                                |
| --- | ------------------------------------------ | ---------------------------------------------------- | -------------------------------------------- |
| 1   | `components/layout/site-header.tsx:165`    | logo `href="/"`                                      | keep (landing)                               |
| 2   | `site-header.tsx:45`                       | LocationSelect → `router.push("/?location=…")`       | → `/explore`                                 |
| 3   | `site-header.tsx:110`                      | HeaderSearch → `router.push("/?q=…")`                | → `/explore`                                 |
| 4   | `components/layout/site-footer.tsx:24`     | "Marketplace" `href="/"`                             | → `/explore`                                 |
| 5   | `components/market/category-rail.tsx:20`   | "All" chip `href="/"`                                | → `/explore`                                 |
| 6   | `category-rail.tsx:27`                     | chips `href="/?category=…"`                          | → `/explore?…`                               |
| 7   | `components/market/hero-bento.tsx:51`      | trending chips `href="/?q=…"`                        | → `/explore`                                 |
| 8   | `components/market/filter-toolbar.tsx:173` | "Clear all" `href="/"`                               | → `/explore`                                 |
| 9   | `lib/search-params.ts:84`                  | `urlWithPatch()` builds `/…` URLs — the single codec | add base-path parameter (default `/explore`) |
| 10  | `marketplace-view.tsx:54`                  | reset → `history.replaceState(null, "", "/")`        | → `/explore`                                 |
| 11  | `components/auth/auth-panel.tsx:37`        | "Browse as Guest" `href="/"`                         | → `/explore`                                 |
| 12  | `components/auth/sign-up-view.tsx:82`      | post-signup `router.push("/")`                       | → `/explore`                                 |

**Auth flows & account (6):**

| #   | File                                        | Behavior                                 | Change               |
| --- | ------------------------------------------- | ---------------------------------------- | -------------------- |
| 13  | `components/auth/sign-in-view.tsx:42`       | `next = searchParams.get("next") ?? "/"` | default → `/explore` |
| 14  | `components/admin/admin-shell.tsx:149`      | signOut → `router.push("/")`             | → `/explore`         |
| 15  | `admin-shell.tsx:394`                       | "Storefront" header button `href="/"`    | → `/explore`         |
| 16  | `components/admin/admin-denied.tsx:23`      | 403 "Back to the marketplace" `href="/"` | → `/explore`         |
| 17  | `components/layout/user-avatar-menu.tsx:49` | signOut → `router.push("/")`             | → `/explore`         |
| 18  | `components/account/profile-view.tsx:35`    | signOut → `router.push("/")`             | → `/explore`         |

**Marketplace surface extras (3):**

| #   | File                                             | Behavior                                    | Change       |
| --- | ------------------------------------------------ | ------------------------------------------- | ------------ |
| 19  | `components/account/saved-items-tab.tsx:47`      | empty state "Browse marketplace" `href="/"` | → `/explore` |
| 20  | `components/market/listing-detail-client.tsx:33` | "Back to marketplace" `href="/"`            | → `/explore` |
| 21  | `components/market/seller-profile-client.tsx:30` | back link `href="/"`                        | → `/explore` |

**Infrastructure & SEO (4):**

| #   | File             | Behavior                                                                                              | Change                                                                                |
| --- | ---------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 22  | `app/sitemap.ts` | `routes = ["", "/brand", "/listings", "/sellers", "/auth/sign-in", "/auth/sign-up"]`; `""` priority 1 | add `/explore`; drop 404 entries `/listings`, `/sellers` (defect) or add index routes |
| 23  | `app/robots.ts`  | allow `/`, disallow `/api/ /admin /settings /dashboard /profile /post`                                | no change needed                                                                      |
| 24  | `src/proxy.ts`   | optimistic cookie gate for protected routes; sign-in `next` passthrough                               | add legacy-URL redirect (see Blueprint A.2)                                           |
| 25  | `next.config.ts` | **no `redirects`/`rewrites` at all**                                                                  | clean slate — add nothing if proxy.ts handles it                                      |

**E2E (10 `goto("/")` + 1 URL regex across 3 files):**

| #   | File                                    | Behavior                                                           | Change                                     |
| --- | --------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------ |
| 26  | `e2e/storefront.spec.ts`                | 5× `page.goto("/")` (feed, category, typo search, currency, theme) | → `/explore`                               |
| 27  | `e2e/admin.spec.ts:58,67,78`            | 3× `goto("/")` asserting announcement strip                        | → `/explore`                               |
| 28  | `e2e/account.spec.ts:14`                | `toHaveURL(/\/$/)` after demo login                                | → `/\/explore$/`                           |
| 29  | `e2e/helpers.ts`                        | no direct coupling                                                 | none                                       |
| 30  | `src/__tests__/home.test.tsx` (3 tests) | renders `/` storefront                                             | retarget to `/explore` + new landing tests |

**Docs & README (text-only, 4):** `apps/docs/src/app/page.tsx:6,65` ("Open the live storefront" → root URL), `apps/docs/content/docs/getting-started/quick-start.mdx:106`, `README.md:22,167`, `CASE_STUDY.md`/`LAUNCH_KIT.md`/`DEPLOYMENT.md` live links.

**Verified decoupled (no change needed, 6):** `packages/client` (builds only `baseUrl + /api/v1`), `packages/mcp` (DB-direct, no web URLs), `lib/api/openapi.ts` server URL, root `layout.tsx` metadataBase, `.env.example`, robots.

### 2.3 Forms inventory — the corrected picture

**Already TanStack Form v1 + Zod 4 (consumer layer):** sign-in (email + phone-OTP tabs), sign-up (5 fields + live strength meter), post wizard steps 1 (details + **dynamic category attributes** compiled to Zod via `buildCategoryAttributeSchema`) and 2 (description), settings public profile, report dialog. Pattern: `useForm` + `validators: { onSubmit: schema }` + `form.Field` render props + sonner toasts.

**Raw `useState` forms — the actual v2 migration list (13):**

| Form                                               | File                                                                   | Fields / complexity                                                                                                                                                                             | Priority                |
| -------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Moderation bulk-reject                             | `components/admin/moderation-view.tsx:323-368`                         | preset chips + free text ≤500                                                                                                                                                                   | High (9B)               |
| Risk Inspector reject                              | `components/admin/risk-inspector.tsx:280-342`                          | preset chips + input                                                                                                                                                                            | High (9B)               |
| **Category create/edit + attributeSchema builder** | `components/admin/categories-view.tsx` + `category-schema-builder.tsx` | controlled `CategoryAttributeDef[]` array editor; key normalization, type select, options CSV, min/max, reorder buttons, 6 presets, live preview pane — **highest form complexity in the repo** | High (9C, field arrays) |
| Webhooks register                                  | `components/admin/webhooks-view.tsx:213-274`                           | URL regex + 6 event checkboxes                                                                                                                                                                  | Medium (9B)             |
| Announcement publisher                             | `components/admin/bento-overview.tsx:301-334`                          | text ≤280 + switch                                                                                                                                                                              | Medium (9B)             |
| Platform settings                                  | `components/admin/settings-view.tsx`                                   | 10 controls                                                                                                                                                                                     | Medium (9B)             |
| Users ban dialog                                   | `components/admin/users-view.tsx:373-429`                              | reason + days                                                                                                                                                                                   | Medium (9B)             |
| Users role dialog                                  | `users-view.tsx:432-472`                                               | role select                                                                                                                                                                                     | Medium (9B)             |
| Reports take-down                                  | `components/admin/reports-view.tsx:275-338`                            | checkbox + note ≤500                                                                                                                                                                            | Medium (9B)             |
| Chat composer (listing)                            | `components/market/chat-panel.tsx`                                     | trim-only                                                                                                                                                                                       | Low (skip or light)     |
| Messages composer                                  | `components/account/messages-tab.tsx`                                  | trim-only                                                                                                                                                                                       | Low                     |
| Admin quick-jump                                   | `admin-shell.tsx:152,319`                                              | 1 input                                                                                                                                                                                         | Replaced by ⌘K (9B)     |
| API-key naming                                     | `components/account/api-keys-panel.tsx`                                | 1 input                                                                                                                                                                                         | Low                     |

**Native `<form>` + URL writes (not TanStack candidates, they are filters):** header search, filter-toolbar price/attr facets — migrate to nuqs, not forms.

### 2.4 Data tables audit

Shared wrapper: `components/admin/admin-data-table.tsx` on **react-table v8** `useReactTable`; props: `columns, data, isLoading, search?, facets?, onReset?, toolbarExtra?, getRowId?, bulkActions?, onSelectionChange?, serverPagination?, serverSorting?, initialSorting?, emptyState…`. Features today: sortable headers with `aria-sort`, select-all column, bulk-action bar, Standard/Compact density toggle, column-visibility menu, skeleton rows, server pagination + sorting, CSV export (inventory). **No row keyboard navigation, no pinned columns, no filter chips, no saved views, no slide-over detail, no facet counts.**

| Route                 | File                    | URL state today                                                                  | Gaps vs best-in-class                                                                                      |
| --------------------- | ----------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `/admin/moderation`   | `moderation-view.tsx`   | **URL-synced** (`q, status, page`)                                               | sort locked to `riskScore asc`; no facets beyond status tabs; inspector is a 380px side panel, not a Sheet |
| `/admin/listings`     | `inventory-view.tsx`    | **URL-synced** (`q, status, category, location, page`); sort is local `useState` | sort not URL-persisted; no row detail sheet; facet options not counted                                     |
| `/admin/users`        | `users-view.tsx`        | local `useState`                                                                 | no URL state; no investigation drawer; no facet counts                                                     |
| `/admin/reports`      | `reports-view.tsx`      | local                                                                            | no URL state; no aging/SLA indicator                                                                       |
| `/admin/transactions` | `transactions-view.tsx` | local                                                                            | revenue aggregated client-side from a 100-row fetch; no sparklines                                         |
| `/admin/webhooks`     | `webhooks-view.tsx`     | **card grid, no table**                                                          | no delivery log at all (counters only)                                                                     |
| `/admin/audit-logs`   | `audit-logs-view.tsx`   | local                                                                            | no virtualization for long streams                                                                         |
| `/admin/analytics`    | `analytics-view.tsx`    | —                                                                                | CSS bars + Chart.js histogram; no drilldowns                                                               |
| `/admin/categories`   | `categories-view.tsx`   | card grid                                                                        | builder is raw state (see §2.3)                                                                            |

### 2.5 Charts audit (complete Chart.js surface)

`components/admin/chart-canvas.tsx` — `chart.js/auto` full bundle; kinds `area | bar | doughnut`; theme-aware via `usePreferences().theme`; lifecycle-safe; `role="img" aria-label` wrapper; height default 260. Exactly **4 instances**: `/admin` velocity **area** (revenue/listings toggle), `/admin` status **doughnut**, `/admin` activity **bar** (2 datasets), `/admin/analytics` risk-distribution **bar**. Tests: `chart-canvas.test.tsx` (3, mocked) + e2e `canvas` count ≥ 2 on `/admin`. All other "charts" are CSS progress bars/meters. Migration map to `@tanstack/charts` marks is in Blueprint C.3.

### 2.6 URL state audit

`useSearchParams` consumers (7): marketplace-view (feed filters), site-header ×2 (location, q), profile-view (`tab`), sign-in-view (`next`), moderation-view, inventory-view. Writers (11): the coupling table §2.2 plus `profile-view.tsx:101` (`?tab=`), `moderation-view.tsx:79` (`router.replace`), `inventory-view.tsx:88`. Sort is never URL-persisted in admin inventory. **nuqs: zero usage.**

### 2.7 Schema facts relevant to the ops plane

19 tables across `auth.ts` (user incl. `trustScore` default 80, `role`, `banned`, `kycStatus`; session incl. `impersonatedBy`; apikey incl. `permissions` jsonb; user_preferences incl. `theme`, `preferredCurrency`), `marketplace.ts` (listings with `publicId AD-XXXX`, `riskScore` default 95 + `riskReasons` jsonb + `similarityFlag`, `attributes` jsonb, `searchVector` tsvector generated + GIN, `idx_listings_title_trgm` GIN; categories with `attributeSchema` jsonb), `messaging.ts`, `ops.ts` (reports `RPT-`, transactions `TX-`, webhooks `WH-` **without deliveries table**, audit_logs with `stream` enum + indexes, announcements, platform_settings, rate_limit_buckets). **Gaps for v2:** `webhook_deliveries` (log with status/latency/payload/retry), `listings.statusChangedAt` (queue aging), saved-views persistence (decision: URL + localStorage, see Blueprint C.1).

### 2.8 Design system current state

- Tailwind v4 CSS-first (no config file); tokens in `globals.css`; canonical source `packages/core/src/brand.ts` (`BRAND_TOKENS`, `OPENTROVE_BRAND`, `OPENTROVE_CURRENCIES`).
- Palette (light → dark): `--background #f7f8fc → #000008`; `--card #ffffff → #080523`; `--primary` Royal Cobalt `#010094 → #4f46e5`; `--ring #261598 → #7548d2`; `--chart-1..5` dark `#4f46e5 #7548d2 #261598 #1a1652 #c7d2fe`; borders dark `rgba(255,255,255,.12)`.
- Signature gradients: `.nebula-gradient`, `.royal-gradient`, `.aurora-gradient`, `.nebula-stars`.
- Fonts: Geist (`--font-sans`), Geist Mono (`--font-mono`), Space Grotesk (`--font-display`). Radius scale `--radius: 0.75rem` with derived steps.
- Theme: zero-flash inline script + `localStorage["opentrove-theme"]`, dark default, class strategy; user preference persisted server-side when signed in.
- UI primitives (18): avatar, badge, button, card, checkbox, dialog, dropdown-menu, input, label, popover, select, separator, sheet, skeleton, slider, switch, tabs, textarea, tooltip — **missing: sidebar, command (cmdk), breadcrumb, form/Field, table primitives, chart**.
- A11y strengths: `aria-sort`, `role="alert"` on field errors, `aria-current`, `aria-pressed`, `role="toolbar"`, sr-only titles on drawers, Radix focus traps. Missing: skip-to-content link; no `error.tsx`/`not-found.tsx` boundaries.

### 2.9 What v1 already gets right (keep in v2)

TanStack Form/Query as first-class layers; AdminDataTable's server pagination/sorting contract; deterministic seed with demo credentials; RBAC (server gate + API actors); benchmark harness wired to `pnpm bench`; currency reactivity end-to-end; Biome + commitlint + husky discipline; e2e against **deployed** targets (preview + production); a11y discipline in tables/wizards; Zustand draft persistence in the post wizard.

---

## 3. Part II — Empirical library verification (npm registry, 2026-12-21)

### 3.1 TanStack Charts — the definitive answer

**Package history (registry `time` data):** both `@tanstack/charts` and `@tanstack/react-charts` were **created 2026-07-29** (`0.0.0`), went through rapid 0.x releases July–Sept, hit **1.0.0 on 2026-10-03**, and latest **1.5.1** on 2026-12-15 (core) / 2026-12-17 (react wrapper). The registry contains **no pre-2026 versions** of either package. (`@tanstack/react-charts@1.5.1` is a **6.4 KB compatibility package** that depends on `@tanstack/charts@1.5.1` exactly; its README: "This compatibility package remains supported for existing applications. New applications use the React adapter from `@tanstack/charts/react`.")

**Install & imports (verified from tarball exports map):**

```bash
pnpm add @tanstack/charts
```

```tsx
"use client";
import { useMemo } from "react";
import { defineChart, lineY } from "@tanstack/charts";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { Chart } from "@tanstack/charts/react";
```

**Capabilities vs our needs:**

| Need                                         | Verdict      | How                                                                                                                                                  |
| -------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Multi-series area/line (velocity)            | ✅           | `lineY`/`areaY` marks + `stack` transform; direct labels recommended                                                                                 |
| Bar / stacked bar (activity, risk histogram) | ✅           | `barX`/`barY` + `stack`; `binX` for histograms                                                                                                       |
| Donut (status split)                         | ✅           | opt-in polar subpath: `pie` transform + `radialArc` (responsive `innerRadius`); radar available                                                      |
| KPI sparklines                               | ✅ (pattern) | no dedicated mark; documented pattern = guide-free hosts (their "122 premium KPI sparklines" catalog example)                                        |
| Tooltips                                     | ✅           | definition extension `tooltip` + React bodies via `@tanstack/charts/react/tooltip` (`renderTooltipBody`, pinning, portal)                            |
| Click-to-filter drilldown                    | ✅           | `onSelect(point)` (click + keyboard), `onFocusChange`, `onFocusGroupChange`                                                                          |
| SSR under cacheComponents                    | ✅           | default SVG entry server-renders the complete accessible SVG at `initialWidth`; definitions live in client components, data crosses the RSC boundary |
| Responsive resize                            | ✅           | container-driven via ResizeObserver; `height` default 320, `aspectRatio`                                                                             |
| Theming                                      | ✅           | CSS-first: `currentColor` + `--ts-chart-1..6` variables — trivially mapped to our `--chart-*` tokens                                                 |
| Time axes                                    | ⚠️           | `d3-scale` must be added manually (compact `linear/band/point/ordinal` scales built in)                                                              |
| Bundle                                       | ✅           | 43.21–49.50 kB gzip across 12 controlled builds (their `comparison.md`, baseline 2026-10-14) vs Chart.js 45.78–59.61 kB                              |

**Gotchas (verified):** ESM-only exports (no CJS fallback — fine for Next 16/Turbopack; Vitest must transform), `@types/d3-*` shipped as runtime deps, polar marks opt-in subpath, motion renderer SVG-only, `grid` lacks stroke-width/dash styling, React Native adapter experimental, stable contract only since 1.0.0 (library is ~5 months old).

**Verdict:** adopt `@tanstack/charts@1.5.1` for the ops plane in Phase 9C (replacing Chart.js 4.6.3 in the one wrapper + 4 instances); keep Chart.js only if a heavyweight scatter use-case appears (none today). Risk profile: young library, but MIT, stable-contract since 1.0, and a smaller-or-equal bundle than Chart.js with SSR + a11y we can't get from canvas.

### 3.2 @tanstack/react-table — v8 → v9

Facts: latest **9.3.3** (2026-12-20); **v9.0.0 stable since 2026-08-04**; last v8 = 8.21.3 (2025-04-14); new runtime dep `@tanstack/react-store`; `useLegacyTable` bridge exists in `/legacy`.

Breaking v8→v9 changes (from the bundled `skills/migrate-v8-to-v9`): `useReactTable` → `useTable`; features opt-in via `tableFeatures({ rowSortingFeature, rowPaginationFeature, rowSelectionFeature, columnPinningFeature, columnVisibilityFeature, columnFacetingFeature, ... })`; `getCoreRowModel()` removed (automatic); row-model getters → `create*` slot functions; **pinning `left/right` → `start/end`** (logical CSS `inset-inline`); `sortingFn` → `sortFn`; `createColumnHelper<TFeatures, TData>()` (features generic first); state via `options.atoms` / per-slice callbacks (top-level `onStateChange` removed); `<table.Subscribe selector>` for narrow re-renders; destructuring rows breaks (prototype methods).

Ecosystem position: **official shadcn data-table docs use v9**; Kiranism (9.3.1), openstatus (9.2.3), tablecn (9.2.4) all on v9; shadcn-admin is the v8 outlier (Vite). Our exposure: `AdminDataTable` is the only `useReactTable` call site — **migrate the wrapper internals once, keep its public props contract, and all five table pages inherit v9**. Risk: moderate-high API churn inside one file + column-def typing updates; mitigated by publishing wrapper tests first (already 5 tests exist) and the `/legacy` bridge if needed. Do **not** start new v8 code in v2.

### 3.3 nuqs 2.10.3

Verified: latest 2.10.3 (2026-11-10); peer `next >=14.2.0`, `react >=18.2 || ^19`; adapter **`nuqs/adapters/next/app`** (mount `NuqsAdapter` in the root layout); parsers `parseAsString/Integer/Float/Boolean/Hex/Index/Timestamp/IsoDateTime/IsoDate/StringEnum/StringLiteral/Json/ArrayOf/NativeArrayOf` + `.withDefault()/.withOptions()`; server side **`nuqs/server`**: `createSearchParamsCache(parsers, { urlKeys })` (React-`cache` scoped), `createLoader` (accepts a `searchParams` **Promise** — the documented PPR/cacheComponents streaming pattern), `createSerializer`; options `shallow` (default true — client-only), `throttleMs` (default 50), `clearOnDefault` (default true), `history: push|replace`. **cacheComponents evidence:** changelog #1334 "fixed stale URL value when revisiting a page under Next.js cacheComponents" (v2.9.0), CI bumped to Next 16.2.0→16.3.6, plus a Next.js PR test matrix. Adoption shape for us: shared per-surface parser modules + `createSearchParamsCache` for server prefetch parity (Kiranism's exact pattern: `src/lib/searchparams.ts` + `getSortingStateParser` + `joinOperator` enum parser).

### 3.4 @tanstack/react-form 1.33.6 (already our layer — upgrades only)

Do **not** install `@tanstack/zod-form-adapter` — that is the legacy v0.42.1 package (pins form-core 0.42.x, peer `zod ^3`). v1 supports **Standard Schema natively** — Zod 4 (our 4.6.7) schemas pass directly in `validators` (we already do this correctly in v1). v2 upgrades: adopt the **official shadcn `<Field>` anatomy** (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldGroup`, `data-invalid`, `aria-invalid`) from `ui.shadcn.com/docs/forms/tanstack-form`; use **field arrays** (`<form.Field name="fields" mode="array">` + `pushValue`) for the category schema builder; `asyncDebounceMs` for async validation; server error mapping shape `{ form, fields: { 'name': [...] } }` from `validators.onSubmitAsync` — fits our API error contracts.

### 3.5 Query & Virtual

`@tanstack/react-query@5.108.9`: `placeholderData: keepPreviousData` is the canonical paginated-table pattern (pair with our existing infinite-query storefront); client `useQuery` is unaffected by `cacheComponents`; RSC prefetch + `HydrationBoundary` documented if we want server-prefetched tables later. `@tanstack/react-virtual@3.15.4`: virtualize `table.getRowModel().rows` (never raw data), `measureElement` for dynamic row heights — candidate for audit-logs only.

### 3.6 shadcn 4.24.1 (CLI) + sidebar/command + diceui

- **CLI 4.24.1** (2026-12-04): Tailwind v4 is the target (`tailwind-merge` v3); monorepo `add <c> -c apps/web`.
- **`sidebar`** (ui.shadcn.com/docs/components/sidebar): `SidebarProvider` (`defaultOpen`, controlled `open`), `collapsible: "offcanvas" | "icon" | "none"`, `variant: "sidebar" | "floating" | "inset"`, `SidebarRail`, `SidebarInset`, `SidebarGroup` (+ collapsible groups), `SidebarMenu/Sub/SubButton`, keyboard shortcut `⌘B` via `SIDEBAR_KEYBOARD_SHORTCUT`, mobile `Sheet` built in, **cookie persistence `sidebar_state` (7 days)** read server-side for `defaultOpen` — compatible with our `(admin)/layout.tsx` (already `instant = false`).
- **`command`** (cmdk 1.1.1): `CommandDialog` palette pattern with groups/shortcuts — our ⌘K currently only focuses the header search (upgrade path in Blueprint C.0).
- **diceui** (sadmann7, 2,146★, MIT): shadcn registry (`npx shadcn@latest add @diceui/<name>`), 52 components incl. **Faceted** (faceted popover with badges — the table-toolbar filter), **Action Bar**, **Timeline**, **Stat**, **Query Builder**, **Tour**; every component ships Base UI + Radix variants. No npm package (`@diceui/core` 404 — registry only). Adoption: cherry-pick Faceted + Action Bar + Timeline; keep our own table core.

### 3.7 Planner live-check vs verified reality

| Claim                                                                               | Verified reality (2026-12-21)                                                                                        | Verdict                                            |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `@tanstack/react-charts` dead/archived 2020 beta (1.1.2/1.1.3), React 16 only       | Registry shows **no pre-2026 versions**; it's the compat package of the new project, latest 1.5.1, peers React 18/19 | Outdated — the name was reused by the 2026 project |
| Use `@tanstack/charts` "v1.5+ (2.1.1, 2.1.3, 2.1.4, 2.1.6)"                         | Real: **1.5.1** (2026-12-15); 2.1.x doesn't exist; 1.0.0 was 2026-10-03                                              | Correct package, wrong versions                    |
| 29 kB gzip                                                                          | Their measured comparison: **43.21–49.50 kB gzip** (still ≤ Chart.js 45.78–59.61)                                    | Number off, conclusion holds                       |
| `nuqs` "1.2.x", supports Next 16 cacheComponents                                    | Real: **2.10.3** (2026-11-10); cacheComponents support confirmed (#1334 fix, Next 16 CI)                             | Version wrong, compatibility right                 |
| `ui-ux-pro-max-skill` ~161k★                                                        | **166,212★**, MIT, active (created 2025-11-30)                                                                       | Confirmed (grown)                                  |
| `satnaing/shadcn-admin` 17k+★, collapsible sidebar + ⌘K                             | **17,408★** — but it is a **Vite SPA** (TanStack Router, Table v8, no nuqs)                                          | Confirmed; import shell patterns only              |
| Kiranism starter (Next 16 + nuqs + TanStack Form/Query/Table)                       | **7,401★**, Next 16.4.6, Table **9.3.1**, Form 1.33.5, Query 5.108.2, nuqs 2.10.3                                    | Confirmed — closest reference stack                |
| openstatus `data-table-filters` (keyboard-first faceted sidebar, chips, slide-over) | **2,297★**, Next 16.2.12, Table 9.2.3, nuqs 2.3.0; all patterns verified in docs                                     | Confirmed                                          |
| sadmann7/shadcn-table / diceui (server DataTables, pinned columns, bulk bar)        | tablecn **6,405★** (Next 16.4.6, Table 9.2.4, nuqs 2.10.1); diceui **2,146★** registry                               | Confirmed                                          |
| Fumadocs site                                                                       | Real URL **fumadocs.dev** (fumadocs.vercel.app 301s)                                                                 | Confirmed                                          |

### 3.8 Compatibility matrix (our stack: Next 16.5.1 `cacheComponents`, React 19.3.1, Tailwind 4.3.3, pnpm 12.29.0)

| Package                   | Latest (date)   | React 19 | Next 16 + cacheComponents        | Tailwind v4            | Notes / risk                                        |
| ------------------------- | --------------- | -------- | -------------------------------- | ---------------------- | --------------------------------------------------- |
| `@tanstack/charts`        | 1.5.1 (12-15)   | ✅       | ✅ SSR SVG; defs in client comps | ✅ `--ts-chart-*` vars | ESM-only; `d3-scale` for time axes; 5-month-old lib |
| `@tanstack/react-table`   | 9.3.3 (12-20)   | ✅       | ✅                               | ✅                     | breaking v8→v9; one wrapper to migrate              |
| `@tanstack/react-form`    | 1.33.6 (12-13)  | ✅       | ✅                               | via shadcn Field       | no zod adapter needed (Standard Schema)             |
| `@tanstack/react-query`   | 5.108.9 (12-18) | ✅       | ✅                               | n/a                    | already in use                                      |
| `@tanstack/react-virtual` | 3.15.4 (12-18)  | ✅       | ✅                               | n/a                    | audit-logs only                                     |
| `nuqs`                    | 2.10.3 (11-10)  | ✅       | ✅ (#1334, Next 16 CI)           | n/a                    | adapter in root layout                              |
| `shadcn` CLI              | 4.24.1 (12-04)  | ✅       | ✅                               | ✅ v4 target           | sidebar/command/breadcrumb/Field via CLI            |
| `cmdk`                    | 1.1.1 (2025-08) | ✅       | ✅                               | ✅                     | powers Command palette                              |
| `diceui` (registry)       | n/a (CLI)       | ✅       | ✅                               | ✅                     | Faceted/Action Bar/Timeline/Stat                    |
| `chart.js` (current)      | 4.6.3 (12-06)   | ✅       | ⚠️ canvas — no SSR               | n/a                    | stays until 9C swap                                 |

### 3.9 Not verified (explicitly)

eBay/Mercari/Facebook trust-ops workbench docs (bot-walled); Linear's complete shortcut table (login wall); diceui release version numbers (client-rendered changelog); openstatus data-table-filters pinned/sticky columns (not documented); whether the 2020 `@tanstack/react-charts` beta ever existed on npm (the registry today shows no pre-2026 versions — the claim is unverifiable, and moot for our decision).

---

## 4. Part III — UI/UX skills & OSS benchmark synthesis

### 4.1 `ui-ux-pro-max-skill` (166,212★, MIT) — verified contents & extracted rules

Datasets: 80 UI styles, 194 industry palettes, 74 font pairings, **141 UX guidelines**, 105 icons, **25 chart types**, 34 landing-page patterns, 1,934-font catalog, BM25 search engine; output contract = `design-system/<slug>/MASTER.md` ("Global Source of Truth") + `tokens.json` (W3C DTCG) + `tokens.css` + per-page overrides.

**Rules we adopt (admin plane):** density dial ≥ 7 → app-shell layout, 8–32 px spacing scale, exclude blur-heavy styles; charts — never distinguish series by hue alone (solid/dashed/dotted + direct labels), ≤ 6 line series, > 15 bar categories → use a table, < 1,000 points → SVG / ≥ 1,000 → Canvas, provide a visible data-table fallback, keyboard chart access (focus reveals values); resilient badges (meaning never color-only); contrast 4.5:1, base 16 px, line-height 1.5, semantic tokens (no raw hex in components). **Rules we adopt (landing):** recommended pattern + CTA placement ("above fold, repeated after testimonials"), one orchestrated motion moment per tier, industry-specific anti-patterns. **Pre-delivery checklist:** no emoji icons, `cursor-pointer`, 4.5:1 light-mode contrast, visible keyboard focus, `prefers-reduced-motion`, reflow test at 375/768/1024/1440 px.

### 4.2 Anthropic `frontend-design` skill — principles

Design-lead stance ("clients rejected templated proposals"); ground every choice in the subject's world; the hero should be "the most characteristic thing". **Five AI-design tells to avoid:** warm cream + terracotta; near-black + single acid-green accent; broadsheet hairlines/zero-radius; SaaS-card kit (identical rounded cards + one soft grey shadow); template chrome (tracked-out eyebrows, `A · B · C` middle dots, spaced em-dashes, mono micro-labels, "→" appended to links). Typography: 1–2 typefaces; don't accent a single word in a headline; no ALL-CAPS labels; no unnecessary eyebrow labels. Motion: "one orchestrated moment beats fade-and-slide on every section". **Writing rules:** CTAs say exactly what happens; same verb through the whole flow; errors explain the fix; empty states are invitations.

### 4.3 Vercel guidelines (new home: `vercel-labs/web-interface-guidelines` + `agent-skills`)

Key rules for our surfaces: **URL as state** + deep-link everything (tabs, filters, pagination); keyboard works everywhere; `:focus-visible` rings never obscured by sticky chrome; hit targets ≥ 24 px (44 mobile); inputs ≥ 16 px on mobile; optimistic updates + rollback; confirm destructive actions; `overscroll-behavior: contain` in modals; **layered shadows (2+)**; semi-transparent borders; concentric nested radii (child ≤ parent); **APCA over WCAG 2** for contrast checks; tabular numbers for comparisons; redundant status cues (never color alone); `prefers-reduced-motion`; CSS > WAAPI > JS animation; only `transform`/`opacity`; never `transition: all`. `react-best-practices` skill: 70 rules across waterfalls (Promise.all + Suspense streaming), bundling (direct imports, next/dynamic), server (React `cache`, `after()`), re-render discipline, rendering (`content-visibility`).

### 4.4 Dashboard/table benchmark synthesis (pattern → source → OpenTrove use)

| Pattern                                                                                       | Verified source                                                                                             | OpenTrove v2 application                                             |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Collapsible sidebar (`icon` mode) + cookie persistence + config drawer                        | shadcn-admin (`sidebar_state` cookie 7d, `collapsible: icon`, RTL, skip-to-main)                            | Replace custom 264 px shell with shadcn Sidebar (Blueprint C.0)      |
| nuqs URL grammar: `page, perPage, sort, joinOperator, search` + per-column params             | Kiranism `src/lib/searchparams.ts` + tablecn `?status=todo,done&sort=createdAt.desc&joinOperator=or`        | Shared parser module + `createSearchParamsCache` server parity (C.1) |
| Faceted filter sidebar with live counts (computed in SQL, excluding the facet's own filter)   | openstatus `data-table-filters` (checkbox+counts, dual slider, debounced input, timerange presets; `Cmd+B`) | Moderation + inventory + webhooks facets (9B-3)                      |
| Filter chips removable via Backspace; a11y live region "42 results, page 2 of 5" after 500 ms | tablecn/diceui                                                                                              | AdminDataTable v2 toolbar (9B-2)                                     |
| Slide-over row detail Sheet generated from one schema, keyboard row nav                       | openstatus `DataTableSheetDetails`                                                                          | Shared `DataTableSheet` for listings/users (9B-6)                    |
| Floating bulk-action bar "{n} selected" + deselect hotkey                                     | openstatus `DataTableFloatingBar` + diceui Action Bar                                                       | Already have a bulk bar — upgrade to diceui pattern                  |
| Pinned columns (`columnPinning {start:[select], end:[actions]}`) + sticky header              | tablecn                                                                                                     | AdminDataTable v2 (9B-2)                                             |
| ⌘K with `key:value` syntax, unions, ranges, command history                                   | openstatus + shadcn-admin + Linear                                                                          | Ops command palette (9B-5)                                           |
| Saved views + "Copy view URL" (URL carries filters)                                           | Linear custom views                                                                                         | URL-presets + named local views (9B-3)                               |

### 4.5 Trust & safety ops synthesis → OpenTrove mapping

| Ops pattern                                                                     | Source                                      | OpenTrove v2                                                               |
| ------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| Keyboard queue triage `J/K` between items                                       | Stripe Radar review                         | Moderation queue walk (9B-7)                                               |
| Single-key decisions + duplicate merge into canonical                           | Linear triage (`1/2/3/H`, canonical picker) | A approve / R reject / F flag / S spotlight / D duplicate→canonical (9B-7) |
| Assign-to-me + owner filter + append-only review timeline                       | Stripe Radar                                | Moderation assignment over `audit_logs` (9C-5)                             |
| Related-entity graph (same customer/IP/card)                                    | Radar "related payments"                    | Same-seller ads + `pg_trgm` duplicate cluster in inspector (9C-4)          |
| Deadline shown per item, color by remaining time, default sort by oldest SLA    | Stripe disputes                             | Queue aging badges 15 m / 1 h / 24 h (9C-5)                                |
| Data-driven facet dropdowns (only values in use, ≤ 100) + reusable search query | Sharetribe Console                          | Facet options from live counts (9B-3)                                      |
| Login-as-user with persistent banner                                            | Sharetribe                                  | Deferred (requires impersonation policy) — flagged open question           |
| Cascade-aware destructive actions ("ban also delists N listings")               | Sharetribe ban UX                           | Ban dialog shows computed blast radius (9C-7)                              |
| Price-vs-median evidence + confidence ranking                                   | Stripe Smart Refunds                        | Trust-engine median badge in inspector (9C-4)                              |

### 4.6 Landing page craft (six sites, patterns → OpenTrove)

| Site            | Copy the pattern                                                                                                                                                               | Avoid                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| better-auth.com | Terminal card with CLI/Prompt/MCP/Skills tabs; live mini-UIs in feature grid; anti-positioning line ("No dashboard clicks. Your auth lives in code"); contributor count wall   | 4-tab terminal overkill in first hero                    |
| fumadocs.dev    | Version number inside the terminal; **deliberate failing state in a demo** (renders TS2345) proving rigor; interactive component demo; "AI-native by default" (MCP + llms.txt) | —                                                        |
| supabase.com    | Star count in nav; dashboard demo with tabs; per-framework code tabs; customer stories with real numbers                                                                       | "Trusted by fast-growing companies" filler               |
| linear.app      | **Product-as-hero with realistic fake data**; one motion language; named testimonials                                                                                          | SaaS enterprise register (Contact sales) — wrong for OSS |
| cal.com         | Agent-literate block ("For Agents: read cal.com/auth.md"); pain-narrative section (email-thread mock); **Compare footer**; open-startup + llms.txt in footer                   | "#1 platform" puffery badge                              |
| dub.co          | Manifesto copy; dense realistic dashboard mockups; **dated changelog strip**; compare links vs 8 named competitors; live counters                                              | Vague logo wall                                          |

### 4.7 Proposed `skills/opentrove-ui-ux/SKILL.md` skeleton

1. Frontmatter + triggers (UI work on landing, marketplace, admin plane) · 2. Identity & grounding (Ethiopian P2P classifieds context first) · 3. Color system — Deep Nebula & Royal Cobalt (named tokens, dark-first, light parity, APCA gates) · 4. Typography (Geist/Space Grotesk/Geist Mono; ops 12–13 px mono numerics `tabular-nums` vs landing display scale) · 5. Landing patterns (hero formula, agent block, proof strips, compare framing) · 6. Admin/ops surfaces (app-shell, density, table & chart rules, keyboard affordances, focus policy, URL-as-state) · 7. Charts & data viz (series limits, encoding rules, dark-surface palettes, fallback tables) · 8. Motion budget · 9. Copy voice (outcome-named CTAs; errors show the exit; Amharic/English considerations) · 10. A11y gate · 11. Anti-patterns (AI tells, SaaS slop, hue-only encoding) · 12. Pre-delivery checklist (375/768/1024/1440 reflow, reduced motion, focus visible, contrast).

---

## 5. Strategic conclusions feeding the Blueprint

1. Route split is mechanically clean (single codec + bounded coupling list; SDK/MCP decoupled; no existing redirects to collide with).
2. Adopt `@tanstack/charts@1.5.1` in Phase 9C; Chart.js surface is small enough to migrate atomically with test coverage.
3. Upgrade `AdminDataTable` internals to react-table **v9** (props-stable) — never write new v8 code.
4. Adopt nuqs as the single URL-state layer (marketplace codec + admin tables) with server-cache parity.
5. Retrofit admin forms to TanStack Form + shadcn `<Field>` (11 dialogs); rebuild the category schema builder on field arrays.
6. Add `webhook_deliveries` + `statusChangedAt` schema; add a measured SLA/ops metric to replace the decorative badge.
7. Import the shadcn Sidebar + Command (cmdk) primitives; cherry-pick diceui Faceted/Action Bar/Timeline.
8. Moderation workbench gets keyboard triage + slide-over inspector + aging + assignment (Stripe/Linear patterns).
9. Landing = product-as-hero with real components and seed data, real benchmark numbers with a drift-guard test, agent-literate `llms.txt` block, compare footer.
10. Fix the small v1 defects in flight: sitemap 404 entries, root `test:e2e` script, skip link + error boundaries.

## 6. Sources

- **npm registry (live `npm view` / `npm pack` tarballs, 2026-12-21):** `@tanstack/charts@1.5.1`, `@tanstack/react-charts@1.5.1`, `@tanstack/react-table@9.3.3`, `@tanstack/table-core@9.3.3`, `@tanstack/react-form@1.33.6`, `@tanstack/zod-form-adapter@0.42.1`, `@tanstack/react-query@5.108.9`, `@tanstack/react-virtual@3.15.4`, `nuqs@2.10.3`, `zod@4.6.7`, `chart.js@4.6.3`, `cmdk@1.1.1`, `sonner@2.0.8`, `shadcn@4.24.1`.
- **Official docs:** tanstack.com/charts (overview/installation/stability/comparison/themes + React adapter guide; docs bundled in the 1.5.1 tarball), tanstack.com/form (validation, arrays, ui-libraries), tanstack.com/query (paginated + SSR guides), nuqs.47ng.com (adapters, parsers, options, server-side, changelog), ui.shadcn.com (sidebar, command, table, data-table, forms/tanstack-form, CLI).
- **GitHub:** satnaing/shadcn-admin (17,408★) + raw sources (layout, cookies, command-menu, config-drawer), Kiranism/next-shadcn-dashboard-starter (7,401★; `searchparams.ts`, `data-table-parsers.ts`), openstatusHQ/data-table-filters (2,297★; docs at data-table.openstatus.dev incl. `llms-full.txt`), sadmann7/shadcn-table (6,405★) + sadmann7/diceui (2,146★; diceui.com/llms.txt), nextlevelbuilder/ui-ux-pro-max-skill (166,212★; SKILL.md, charts.csv), anthropics/skills (~210k★; frontend-design SKILL.md), vercel-labs/web-interface-guidelines (~1.5k★), vercel-labs/agent-skills (36k★; react-best-practices).
- **Product docs:** sharetribe.com help (manage listings/users, pending-ops filtering, login-as-user), docs.stripe.com (radar/review, disputes/responding), linear.app/docs (triage, search, custom-views).
- **Landing pages:** better-auth.com, fumadocs.dev, supabase.com, linear.app, cal.com, dub.co.
- **Internal:** `BENCHMARKS.md` (measured 2026-12-19), `RECOVERY.md` phase logs, repo tree at `dev` @ `b5bca93`.
