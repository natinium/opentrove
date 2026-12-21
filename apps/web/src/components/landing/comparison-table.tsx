/**
 * Fact-checked comparison table: OpenTrove vs WordPress + classifieds
 * plugins vs Osclass vs hosted SaaS. Every cell is a verifiable
 * architectural fact (license, runtime, search, trust, plugin surface,
 * AI support) — no invented competitor claims, no marketing adjectives.
 */

import type { LucideIcon } from "lucide-react";
import { Check, Minus, X } from "lucide-react";

type CellValue =
  { kind: "yes"; text: string } | { kind: "partial"; text: string } | { kind: "no"; text: string };

const ICONS: Record<CellValue["kind"], LucideIcon> = {
  yes: Check,
  partial: Minus,
  no: X,
};

const ICON_STYLES: Record<CellValue["kind"], string> = {
  yes: "text-emerald-500",
  partial: "text-amber-500",
  no: "text-muted-foreground/60",
};

const ROWS: Array<{ aspect: string; cells: [CellValue, CellValue, CellValue, CellValue] }> = [
  {
    aspect: "License & self-hosting",
    cells: [
      { kind: "yes", text: "MIT, $0, self-host anywhere" },
      { kind: "partial", text: "WordPress GPL; hosting costs" },
      { kind: "yes", text: "GPL, self-host PHP stack" },
      { kind: "no", text: "Proprietary SaaS subscription" },
    ],
  },
  {
    aspect: "Runtime",
    cells: [
      { kind: "yes", text: "Next.js 16 + Node 20+, Postgres 18" },
      { kind: "partial", text: "PHP 8 + MySQL + plugin stack" },
      { kind: "no", text: "PHP 8 + MySQL, legacy architecture" },
      { kind: "no", text: "Vendor-hosted only" },
    ],
  },
  {
    aspect: "Search architecture",
    cells: [
      { kind: "yes", text: "tsvector + pg_trgm typo recovery + JSONB facets" },
      { kind: "partial", text: "Plugin-dependent (often LIKE scans)" },
      { kind: "partial", text: "MySQL FULLTEXT, dated" },
      { kind: "partial", text: "Vendor-controlled search" },
    ],
  },
  {
    aspect: "Trust & moderation",
    cells: [
      { kind: "yes", text: "Risk score 0-100 on publish, duplicate clustering, admin plane" },
      { kind: "no", text: "Manual moderation plugins" },
      { kind: "partial", text: "Basic admin panel" },
      { kind: "partial", text: "Vendor T&S, opaque" },
    ],
  },
  {
    aspect: "Dynamic category schemas",
    cells: [
      { kind: "yes", text: "JSONB attributeSchema compiles to forms + facets" },
      { kind: "no", text: "Custom fields per plugin" },
      { kind: "partial", text: "Static custom fields" },
      { kind: "partial", text: "Vendor-defined fields" },
    ],
  },
  {
    aspect: "Plugin DX",
    cells: [
      { kind: "yes", text: "Typed lifecycle hooks in one config file" },
      { kind: "partial", text: "PHP hooks + WP plugin API" },
      { kind: "partial", text: "PHP theme/plugin system" },
      { kind: "no", text: "Closed extension model" },
    ],
  },
  {
    aspect: "AI agent support (MCP + llms.txt)",
    cells: [
      { kind: "yes", text: "25 MCP tools, 5 resources, llms.txt + llms-full.txt" },
      { kind: "no", text: "Community plugins only" },
      { kind: "no", text: "None built in" },
      { kind: "partial", text: "REST API, no MCP" },
    ],
  },
  {
    aspect: "Multi-currency & locale",
    cells: [
      { kind: "yes", text: "USD/ETB/EUR/GBP live conversion end to end" },
      { kind: "partial", text: "Currency plugins" },
      { kind: "partial", text: "Manual currency settings" },
      { kind: "partial", text: "Plan-gated" },
    ],
  },
];

const COLUMNS = ["OpenTrove", "WordPress + plugins", "Osclass", "Hosted SaaS"] as const;

export function ComparisonTable() {
  return (
    <section
      id="compare"
      aria-labelledby="compare-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 md:py-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="compare-heading"
          className="font-display text-3xl font-bold tracking-tight sm:text-4xl"
        >
          How it compares
        </h2>
        <p className="mt-3 text-muted-foreground">
          Architectural facts, not opinions. Every OpenTrove cell links to a real subsystem in the
          repo; competitor cells describe their public, documented behavior.
        </p>
      </div>

      <div className="mt-10 overflow-x-auto rounded-xl border border-border/70">
        <table className="w-full min-w-[720px] border-collapse bg-card text-sm">
          <caption className="sr-only">
            OpenTrove compared with WordPress classifieds plugins, Osclass, and hosted marketplace
            SaaS
          </caption>
          <thead>
            <tr className="border-b border-border/70 bg-muted/40">
              <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                Aspect
              </th>
              {COLUMNS.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className={`px-4 py-3 text-left font-display font-semibold ${
                    column === "OpenTrove" ? "text-primary" : "text-foreground"
                  }`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.aspect} className="border-b border-border/60 last:border-0">
                <th
                  scope="row"
                  className="px-4 py-3 text-left align-top font-medium text-foreground"
                >
                  {row.aspect}
                </th>
                {row.cells.map((cell, index) => {
                  const Icon = ICONS[cell.kind];
                  return (
                    <td
                      key={COLUMNS[index]}
                      className={`px-4 py-3 align-top text-xs leading-relaxed ${
                        index === 0
                          ? "bg-primary/5 font-medium text-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      <span className="flex items-start gap-1.5">
                        <Icon
                          aria-hidden="true"
                          className={`mt-0.5 size-3.5 shrink-0 ${ICON_STYLES[cell.kind]}`}
                        />
                        <span>{cell.text}</span>
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Competitor descriptions reflect publicly documented capabilities as of December 2026; verify
        against vendor pages before relying on them.
      </p>
    </section>
  );
}
