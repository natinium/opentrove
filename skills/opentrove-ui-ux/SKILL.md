---

name: opentrove-ui-ux
description: Design and implementation rules for every OpenTrove web surface - the storefront (/explore), the product landing page (/), and the opentrove-ops admin plane. Encodes the Deep Nebula + Royal Cobalt tokens, typography, spacing, motion budget, accessibility gates, status encoding, chart theming, and the anti-pattern ban list. Use when building, restyling, or reviewing any OpenTrove UI: pages, components, dashboards, tables, forms, charts, or marketing sections.
license: MIT
metadata:
version: 2.0.0
standard: agentskills.io/1.3.4
source: MASTER_DESIGN_SYSTEM.md
compat: - opentrove-web >= 0.3.0
---

# OpenTrove UI/UX Skill (Deep Nebula + Royal Cobalt)

Distilled, agent-sized rules synthesized from `ui-ux-pro-max-skill`,
Anthropic `frontend-design`, and `vercel-labs/web-interface-guidelines`,
grounded in OpenTrove's domain. **The canonical spec is
[`/MASTER_DESIGN_SYSTEM.md`](../../MASTER_DESIGN_SYSTEM.md)** — this file is
the operating checklist; when this file and the master disagree, the master
wins.

## When to use

- Building or restyling any OpenTrove page/section/component.
- Reviewing a PR that touches `apps/web` UI.
- Creating new admin ops surfaces (tables, sheets, charts, forms).
- Writing landing/marketing copy or choosing imagery.

## 1. Tokens first (never raw hex)

- All colors via semantic Tailwind tokens: `bg-card`, `text-muted-foreground`,
  `border-border/70`, `text-primary`… Raw hex only in token definitions
  (`globals.css`, `brand.ts`) and the hero-on-nebula `white/*` scale.
- Core pairs: background `#F7F8FC → #000008`, card `#FFFFFF → #080523`,
  primary Royal Cobalt `#010094 → #4F46E5`, ring `#261598 → #7548D2`,
  destructive `#E11D48 → #F43F5E`, dark border `rgba(255,255,255,0.12)`.
- Charts: consume `--chart-1..6` (6th = cyan `#0891B2` light / `#00E7FF` dark).
  TanStack Charts (9C) reads the `--ts-chart-1..6` mapping 1:1 — never hardcode
  chart colors.
- Gradients `.nebula-gradient` / `.royal-gradient` / `.aurora-gradient` are
  brand moments only (hero, announcements, empty tiles) — never on tables,
  forms, charts, or dialogs.

## 2. Status = color + icon + label

Approved `BadgeCheck` emerald, pending `Clock` amber, flagged `ShieldAlert`
rose, rejected `Ban` violet, sold `Tag` indigo, paused `PauseCircle` deep
violet, draft `FileEdit` slate — always `bg-x/15 text-x` tint + Lucide icon +
text. Never hue alone (triage must survive full desaturation).

## 3. Typography & numbers

- Space Grotesk display, Geist UI, Geist Mono for data.
- `tabular-nums` on every compared number: table cells, KPIs, risk scores,
  SLA counters, prices in lists.
- Landing display: fluid 44–68 px H1, ≤ 68ch measure. Ops: 14 px base,
  12/13 px mono data cells, 16 px section titles. Never < 12 px.

## 4. Layout, spacing, elevation

- 8-pt rhythm (8/16/24/32); content `max-w-6xl`; admin fluid in the sidebar
  inset (9B: `--sidebar-width: 16rem`, icon rail `3rem`).
- Hit targets ≥ 24 px desktop / 44 px mobile; icon buttons keep `aria-label`.
- Child radius ≤ parent radius (base `--radius: 0.75rem`).
- Floating layers use 2-shadow stacks; `backdrop-blur` only on sticky glass +
  overlays, never nested, never on admin data surfaces.

## 5. Motion budget

- ONE orchestrated moment per surface (landing hero). Everything else:
  150–250 ms, `transform`/`opacity` only, `motion-safe:` guarded.
- `transition: all` is banned. No scroll-jacking, autoplay carousels, marquees.

## 6. Accessibility gates (release blockers)

- Skip-to-content link first in tab order → `#main-content`.
- `:focus-visible` rings never clipped by sticky/overflow parents.
- WCAG 2.2 AA contrast (body ≥ 4.5:1); `text-white/70` only ≥ 16 px on nebula.
- Reflow: zero horizontal scroll at 375/768/1024/1440 on marketing + storefront.
- Landmarks + `aria-label` on icon-only controls + live regions for result
  counts and async errors (`role="status"`, `role="alert"`).
- Every flow keyboard-complete; dialogs trap + restore focus.

## 7. Data surfaces (ops plane)

- Tables: sticky header, `aria-sort`, density toggle, mono `tabular-nums`
  cells, result-count live region, empty state with one next action.
- URL state via `nuqs` (9B) — filters/sort/page shareable and back-button
  safe; never local-only `useState` for table state.
- Charts: `--ts-chart-*` tokens, direct labels or legend + data-table
  fallback, ≤ 6 series, ≤ 15 bars (else table), tooltip = popover tokens.
- Sheets for row inspection (slide-over), never full-page navigations for
  detail views inside admin.

## 8. Landing & marketing craft

- Product-as-hero: real product components render the artifact
  (`HeroPreview` = real `ListingCard`s over seeded data `AD-4821`,
  `AD-4808`, `AD-4795`), theme-aware, zero network calls.
- Every number traces to `BENCHMARKS.md` (drift-guarded by
  `launch-stats.test.ts`). CTAs name outcomes ("Explore the Live Demo").
- Code samples in Geist Mono blocks with copy buttons; no Shiki on landing.

## 9. Anti-pattern ban list (PR-blocking)

1. Tracked uppercase eyebrow labels; letter-spaced micro-caps.
2. Middle-dot chains (`A · B · C`).
3. Spaced em-dashes in headings/CTAs.
4. `"→"` appended to links.
5. Invented social proof, `#1` badges, logo walls without verifiable proof.
6. Acid-green hacker accents outside code blocks.
7. Hue-only charts, > 6 series, pies > 5 slices, > 15 bar categories.
8. `transition: all`; gradients on data surfaces; blur inside blur.
9. Raw hex in components; centered text > 80ch.
10. Horizontal overflow < 1024 px on marketing/storefront.

## 10. Review checklist (before shipping a surface)

- [ ] Semantic tokens only; no raw hex; gradients confined to brand moments.
- [ ] Statuses triple-encoded; charts labeled + token-colored.
- [ ] `tabular-nums` on compared numbers; fonts per §3.
- [ ] Skip link + focus rings + contrast + reflow verified (375/768/1440).
- [ ] Motion: one moment, 150–250 ms, transform/opacity, reduced-motion safe.
- [ ] Zero banned patterns (§9); numbers have provenance.
- [ ] Keyboard + screen-reader pass: landmarks, labels, live regions.
- [ ] Dark AND light both inspected (token pairs, not assumptions).
