/**
 * Benchmarks section: the real measured numbers from `BENCHMARKS.md`
 * (2026-12-19), with the reproduction command and a link to the source
 * document. Constants come from `lib/launch-stats.ts` (drift-guarded).
 */
import { ArrowUpRight, Terminal } from "lucide-react";
import { CopyButton } from "@/components/landing/copy-button";
import { Card, CardContent } from "@/components/ui/card";
import { LAUNCH_STATS } from "@/lib/launch-stats";
import { REPO_URL } from "@/lib/site";

const REPO_BENCH_URL = `${REPO_URL}/blob/main/BENCHMARKS.md`;

export function BenchmarksSection() {
  const cards = [
    {
      metric: `${LAUNCH_STATS.ftsP50Ms.toFixed(2)} ms`,
      detail: `P95 ${LAUNCH_STATS.ftsP95Ms.toFixed(2)} ms`,
      label: "Exact full-text search",
      note: "tsvector + GIN, server-side execution, 1,000-listing corpus",
    },
    {
      metric: `${LAUNCH_STATS.trigramP50Ms.toFixed(2)} ms`,
      detail: "typo recovery",
      label: "pg_trgm fuzzy match",
      note: "\u201CMakbook\u201D resolves to MacBook Pro across every candidate title",
    },
    {
      metric: `${LAUNCH_STATS.jsonbKeysetP50Ms.toFixed(2)} ms`,
      detail: "page 2 keyset",
      label: "JSONB filter + keyset cursor",
      note: "attribute equality plus stable cursor pagination",
    },
    {
      metric: `${LAUNCH_STATS.trustPrecision.toFixed(3)}`,
      detail: `recall ${LAUNCH_STATS.trustRecall.toFixed(3)}`,
      label: "Trust engine precision",
      note: "50-listing adversarial set through the production pipeline",
    },
    {
      metric: `${LAUNCH_STATS.storefrontP50Ms} ms`,
      detail: "P95 26 ms",
      label: "Storefront SSR response",
      note: "Vercel production, Fluid Compute, after launch cutover",
    },
    {
      metric: `CLS ${LAUNCH_STATS.storefrontCls}`,
      detail: "no shifts observed",
      label: "Storefront layout stability",
      note: "headless Chromium, 3 samples, production URLs",
    },
  ];

  return (
    <section
      id="benchmarks"
      aria-labelledby="benchmarks-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 md:py-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="benchmarks-heading"
          className="font-display text-3xl font-bold tracking-tight sm:text-4xl"
        >
          Measured, not claimed
        </h2>
        <p className="mt-3 text-muted-foreground">
          Every number below was produced by the repo&rsquo;s own benchmark harness and published
          with the exact command that produced it.
        </p>
      </div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardContent className="flex flex-col gap-1.5 p-5">
              <p className="flex items-baseline gap-2 font-display text-3xl font-bold tabular-nums text-foreground">
                {card.metric}
                <span className="text-xs font-medium text-muted-foreground">{card.detail}</span>
              </p>
              <p className="text-sm font-medium text-foreground">{card.label}</p>
              <p className="text-xs text-muted-foreground">{card.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mx-auto mt-8 flex max-w-3xl flex-col items-center gap-3 rounded-xl border border-border/70 bg-card p-4 sm:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-2 font-mono text-xs text-muted-foreground">
          <Terminal aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <span className="truncate">pnpm bench</span>
          <span className="hidden sm:inline">· reproduces every figure on your stack</span>
        </div>
        <div className="flex items-center gap-2">
          <CopyButton value="pnpm bench" label="pnpm bench" />
          <a
            href={REPO_BENCH_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            BENCHMARKS.md
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Measured {LAUNCH_STATS.measuredOn} against Neon Postgres 18.7 and the live Vercel production
        deployment.
      </p>
    </section>
  );
}
