# OpenTrove Master Design System

> **Canonical design contract for every OpenTrove surface** — storefront
> (`/explore`), product landing (`/`), and the `opentrove-ops` admin plane.
> Codifies Part B of [`V2_UPGRADE_BLUEPRINT.md`](./V2_UPGRADE_BLUEPRINT.md).
> Machine-readable brand constants: [`packages/core/src/brand.ts`](packages/core/src/brand.ts)
> - [`apps/web/src/app/globals.css`](apps/web/src/app/globals.css).
> Agent-facing distilled rules: [`skills/opentrove-ui-ux/SKILL.md`](skills/opentrove-ui-ux/SKILL.md).
>
> **Version:** 2.0 (Phase 9A) · **Theme:** Deep Nebula + Royal Cobalt · **License:** MIT

Synthesis sources: `ui-ux-pro-max-skill` (166k★, structure + anti-pattern catalog),
Anthropic `frontend-design` (typography-first, motion discipline), and
`vercel-labs/web-interface-guidelines` (focus, tabular numerals, hit targets),
grounded in OpenTrove's own domain (classifieds trust, moderation velocity,
agent-literate surfaces).

---

## 1. Brand concept

**Deep Nebula + Royal Cobalt.** Dark-first: a near-black indigo cosmos
(`#000008 → #1A1652`) where Royal Cobalt and Aurora actions glow. Light mode is
a Clean Surface counterpart (`#F7F8FC` canvas, `#010094` actions) — never an
inverted afterthought. Gradients (`nebula`, `royal`, `aurora`) are **brand
moments only** (landing hero, announcement variants, empty-state tiles) and are
forbidden on data surfaces (tables, forms, charts, dialogs).

| Name                | Light                    | Dark                     | Role                                  |
| ------------------- | ------------------------ | ------------------------ | ------------------------------------- |
| Background (canvas) | `#F7F8FC`                | `#000008`                | App canvas (Obsidian in dark)         |
| Midnight card       | `#FFFFFF`                | `#080523`                | Cards, sheets, popovers               |
| Royal Cobalt        | `#010094`                | `#4F46E5`                | Primary actions, links, active states |
| Violet Ring         | `#261598`                | `#7548D2`                | Focus rings, secondary accents        |
| Aurora deep         | `#EEF2FF` text `#261598` | `#1A1652` text `#C7D2FE` | Accent surfaces, chips                |
| Destructive         | `#E11D48`                | `#F43F5E`                | Destructive + flagged states          |
| Border hairline     | `#E2E8F0`                | `rgba(255,255,255,0.12)` | Borders (semi-transparent on dark)    |

## 2. Color tokens

### 2.1 Core tokens (`globals.css` — semantic only in components)

The canonical pairs live in `:root` / `.dark` of `globals.css` and in
`BRAND_TOKENS` (`packages/core/src/brand.ts`). Components **must** use semantic
tokens (`bg-card`, `text-muted-foreground`, `border-border/70`) — never raw hex.
Raw hex is allowed only inside token definitions, gradient utility classes, and
documented exceptions (e.g. the landing's hero text-on-nebula `white/70` scale).

### 2.2 Chart palette (`--chart-1..6`)

| Token       | Light     | Dark      | Usage                                              |
| ----------- | --------- | --------- | -------------------------------------------------- |
| `--chart-1` | `#010094` | `#4F46E5` | Primary series / Royal Cobalt                      |
| `--chart-2` | `#261598` | `#7548D2` | Secondary series / Violet Ring                     |
| `--chart-3` | `#4F46E5` | `#261598` | Tertiary series                                    |
| `--chart-4` | `#7548D2` | `#1A1652` | Quaternary series                                  |
| `--chart-5` | `#C7D2FE` | `#C7D2FE` | Muted/contrast series (shared)                     |
| `--chart-6` | `#0891B2` | `#00E7FF` | **Cyan** — sixth series, KPI deltas, hover accents |

`--chart-6` was added in Phase 9A (light `#0891B2` cyan-600 / dark `#00E7FF`
neon cyan) so six-series compositions never reuse a hue.

### 2.3 TanStack Charts token contract (`--ts-chart-1..6`)

`@tanstack/charts` (Phase 9C) themes via CSS variables. OpenTrove maps them 1:1:

```css
:root {
  --ts-chart-1: var(--chart-1);
  --ts-chart-2: var(--chart-2);
  --ts-chart-3: var(--chart-3);
  --ts-chart-4: var(--chart-4);
  --ts-chart-5: var(--chart-5);
  --ts-chart-6: var(--chart-6);
  --ts-chart-grid: var(--border);
  --ts-chart-tick: var(--muted-foreground);
  --ts-chart-tooltip-bg: var(--popover);
  --ts-chart-tooltip-fg: var(--popover-foreground);
}
```

Charts read tokens at render time, so theme switching needs zero chart re-mount.
Any future chart library integration must route colors through this contract —
a chart that cannot consume CSS variables is a lint-blocked dependency.

## 3. Redundant status encoding contract

**Every status = color + Lucide icon + text label. Never hue alone.** ~8% of
men are color-vision deficient and statuses are operational decisions.

| Status   | Light bg / text | Dark bg / text | Icon                            | Label      |
| -------- | --------------- | -------------- | ------------------------------- | ---------- |
| approved | `#10B981` tint  | `#10B981` tint | `BadgeCheck`                    | "Approved" |
| pending  | `#F59E0B` tint  | `#F59E0B` tint | `Clock`                         | "Pending"  |
| flagged  | `#F43F5E` tint  | `#F43F5E` tint | `ShieldAlert` / `AlertTriangle` | "Flagged"  |
| rejected | `#7548D2` tint  | `#7548D2` tint | `Ban`                           | "Rejected" |
| sold     | `#4F46E5` tint  | `#4F46E5` tint | `Tag`                           | "Sold"     |
| paused   | `#261598` tint  | `#261598` tint | `PauseCircle`                   | "Paused"   |
| draft    | `#94A3B8` tint  | `#94A3B8` tint | `FileEdit`                      | "Draft"    |

Tints: `bg-<color>/15 text-<color>` (v1 convention, keep). A color-blind
operator must be able to triage the moderation queue with the color channel
fully desaturated.

## 4. Typography

| Face              | Variable         | Use                                                                          |
| ----------------- | ---------------- | ---------------------------------------------------------------------------- |
| **Space Grotesk** | `--font-display` | Display headlines, card titles, prices, brand moments                        |
| **Geist**         | `--font-sans`    | All UI text, body, labels                                                    |
| **Geist Mono**    | `--font-mono`    | Data cells, IDs (`AD-4821`), prices in tables, metrics, code, keyboard chips |

Rules:

- **`tabular-nums` everywhere numbers are compared** — admin table cells, KPI
  cards, benchmark strips, risk scores, SLA counters. Priced/quantified ops
  surfaces default to Geist Mono `tabular-nums`.
- **Landing display scale (fluid, clamp):** H1 `44px → 68px`, H2 `32px → 44px`,
  H3 `24px → 32px`, body `16px → 18px`, measured line-length `≤ 68ch`,
  subhead `text-white/70` on nebula.
- **Ops hierarchy:** 12/13 px mono data cells, 14 px base UI, 16 px section
  titles, 14 px semibold card titles. Density beats decoration on admin.
- Never below 12 px; never more than two faces + one mono on a surface.

## 5. Spacing, density & layout

- **8-pt spacing scale:** `8 / 16 / 24 / 32` (Tailwind `p-2 / p-4 / p-6 / p-8`)
  for section rhythm; `4` only for micro-adjustments inside components.
- **Density:** admin tables keep the Standard / Compact toggle (Standard row
  ~56 px, Compact ~40 px). Storefront cards use the 12/16 px v1 rhythm.
- **Max widths:** storefront & landing content `max-w-6xl` (1152 px);
  prose/readable `max-w-prose`; admin fluid within the sidebar inset.
- **Sidebar (Phase 9B):** shadcn tokens `--sidebar-width: 16rem` (264 px) and
  `--sidebar-width-icon: 3rem`; collapsible to icon rail; cookie-persisted.
- **Hit targets:** ≥ 24 px desktop, ≥ 44 px mobile (Vercel guideline). Icon
  buttons keep `size-8`+ on desktop and are never the only tap affordance on
  mobile.
- **Concentric radii:** child radius ≤ parent radius; base `--radius: 0.75rem`
  with the derived `sm/md/lg/xl/2xl/3xl/4xl` steps in `globals.css`.

## 6. Elevation & surfaces

- **Layered 2-shadow stacks** for floating elements (sticky headers, trays,
  sheets): shadow + tighter shadow, both tinted toward the canvas, e.g.
  `shadow-lg shadow-black/10` (light) / `shadow-black/40` (dark).
- **Semi-transparent borders on dark** (`rgba(255,255,255,0.12)`) — solid gray
  borders on near-black look like 2009 admin panels.
- **Elevation ladder:** canvas < card < popover/sheet < toast/dialog. Never
  stack two blur surfaces (no `backdrop-blur` inside `backdrop-blur`).
- **Blur budget:** `backdrop-blur` allowed on sticky nav glass + overlays only.
  Admin data surfaces are opaque.

## 7. Motion budget

- **One orchestrated hero moment** per product surface (the landing hero
  preview assembly). Everything else is functional transition.
- **Functional transitions:** 150–250 ms, `transform` and `opacity` **only**.
  Zero `transition: all` (it animates layout and drops frames).
- **`prefers-reduced-motion` contract:** every entrance/parallax/animated
  number wraps in `motion-safe:` utilities or the existing
  `tw-animate-css` shorthands that respect the media query. With reduced
  motion, content appears instantly and nothing auto-plays.
- **No scroll-jacking, no autoplay carousels, no marquee tickers.** Counters
  may animate once on first view, then settle.

## 8. Accessibility gates (release blockers)

1. **Skip-to-content link** as the first focusable element of every layout
   (`sr-only focus:not-sr-only`, targets `#main-content`).
2. **`:focus-visible` rings never clipped** by sticky chrome or
   `overflow-hidden` parents (ring offset inside, not outside).
3. **Contrast:** body text ≥ 4.5:1, large text/UI ≥ 3:1 (WCAG 2.2 AA).
   `text-white/70` on Deep Nebula passes for ≥ 16 px only.
4. **Redundant status encoding** (§3) and **charts never hue-only** (§2.3 +
   §10): pair color with label, pattern, or direct labels.
5. **Reflow at 375 / 768 / 1024 / 1440 px:** no horizontal scroll on the
   landing or storefront (data tables may scroll inside their own container).
6. **Semantic landmarks:** `<header> <nav> <main id="main-content"> <footer>`;
   icon-only buttons carry `aria-label`; live regions announce table result
   counts and async failures (`role="status"` / `role="alert"`).
7. **Keyboard completeness:** every interactive flow operable without a
   pointer; focus order matches visual order; dialogs trap and restore focus
   (Radix default).

## 9. Voice & content rules (UI copy)

- CTAs **name the outcome**: "Explore the Live Demo", "Deploy in Five
  Minutes" — never "Submit", "Learn more", "Get started".
- Numbers need provenance: any benchmark/claim shown in UI traces to
  `BENCHMARKS.md` / `CASE_STUDY.md` (the `launch-stats.test.ts` drift-guard
  enforces this for the landing).
- Buttons are sentence-case ("Post ad free" → "Post your first ad"); errors
  say what happened + the next action; empty states offer the one best next
  step as a link.

## 10. Anti-Patterns Ban List (lint-enforceable by review)

**AI-slop tells — never ship:**

1. Tracked uppercase eyebrow labels (`M A R K E T I N G`, letter-spaced
   micro-caps above headings).
2. Middle-dot chains as fake hierarchy (`Fast · Secure · Open`).
3. Spaced em-dashes (`word — word` with spaces) in headings or CTAs.
4. `"→"` appended to links/buttons ("Read the docs →").
5. Fake social proof: invented user counts, `#1` claims, unnamed logo walls.
6. Acid-green-on-near-black "hacker" accents outside terminal/code blocks.
7. Three-column feature cards with identical 12-word blurbs.

**Data-viz bans:**

8. Hue-only chart series (> 6 series), rainbow palettes, 3-D/ donut
   explosions, pie charts with > 5 slices (use a bar or table).
9. > 15 bar categories (switch to a table); dual uncited y-axes.

**Craft bans:**

10. `transition: all`; layout-animating shadows; blur inside blur.
11. Gradients on data surfaces (tables, forms, charts, dialogs).
12. Raw hex in components (§2.1); centered long-form text blocks > 80ch.
13. Buttons without affordance contrast (ghost button as the only primary
    CTA on a marketing surface).
14. Horizontal overflow below 1024 px on marketing/storefront surfaces.

## 11. Enforcement map

| Rule                         | Where it lives                                  | Enforced by                                    |
| ---------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| Semantic tokens              | `globals.css` + `brand.ts`                      | Review + `chart-token` greps                   |
| `--chart-6` / `--ts-chart-*` | `globals.css`, `brand.ts`                       | `launch-stats`-style drift tests (9C)          |
| Status triple-encoding       | `STATUS_STYLES` (`lib/format.ts`), admin badges | Review checklist                               |
| Landing numbers provenance   | `apps/web/src/lib/launch-stats.ts`              | `launch-stats.test.ts`                         |
| Anti-patterns                | This document                                   | `skills/opentrove-ui-ux/SKILL.md` agent review |
| Skip-to-content + boundaries | `layout.tsx`, `not-found.tsx`, `error.tsx`      | `landing.spec.ts` E2E                          |

New surfaces MUST read this document before implementation; PRs introducing a
banned pattern are rejected regardless of visual taste.
