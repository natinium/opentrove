/**
 * Quantified proof strip under the hero. Every number is imported from
 * `lib/launch-stats.ts` and drift-guarded against `BENCHMARKS.md` by
 * `launch-stats.test.ts` — the landing cannot lie about measurements.
 */

import type { LucideIcon } from "lucide-react";
import { Boxes, FlaskConical, Scale, ScanSearch, ShieldCheck } from "lucide-react";
import { LAUNCH_STATS } from "@/lib/launch-stats";

export function ProofStrip() {
  const items: Array<{ icon: LucideIcon; value: string; label: string }> = [
    {
      icon: ScanSearch,
      value: `${LAUNCH_STATS.ftsP50Ms.toFixed(2)} ms`,
      label: "Exact FTS P50 (server-side)",
    },
    {
      icon: ShieldCheck,
      value: `${Math.round(LAUNCH_STATS.trustFlaggedAccuracy * 100)}%`,
      label: "Trust Engine flagged accuracy",
    },
    {
      icon: FlaskConical,
      value: `${LAUNCH_STATS.vitestTests + LAUNCH_STATS.e2eTests}`,
      label: `Automated tests (${LAUNCH_STATS.vitestTests} Vitest + ${LAUNCH_STATS.e2eTests} E2E)`,
    },
    {
      icon: Boxes,
      value: `${LAUNCH_STATS.openApiPaths}`,
      label: "OpenAPI 3.1 paths",
    },
    {
      icon: Scale,
      value: LAUNCH_STATS.license,
      label: "License, self-host free",
    },
  ];

  return (
    <section aria-label="Measured proof points" className="border-b border-border/60 bg-card/40">
      <dl className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6 lg:grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex flex-col items-center gap-1.5 text-center lg:items-start lg:text-left"
            >
              <dd className="order-1 flex items-center gap-2 font-display text-2xl font-bold tabular-nums text-foreground">
                <Icon aria-hidden="true" className="size-5 text-primary" />
                {item.value}
              </dd>
              <dt className="order-2 text-xs text-muted-foreground">{item.label}</dt>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
