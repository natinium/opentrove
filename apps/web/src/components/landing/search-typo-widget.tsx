"use client";

/**
 * Interactive typo-recovery mini-widget for the search bento card: cycles
 * through real misspellings and shows the `pg_trgm` resolution against the
 * seeded corpus. Deterministic, zero network.
 */
import { ArrowRight, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const CASES = [
  {
    typo: "Makbook",
    resolved: "MacBook Pro M4 Max 48GB — Sealed",
    publicId: "AD-4821",
    score: "0.62",
  },
  {
    typo: "Porche Carera",
    resolved: "Porsche 911 Carrera GTS 2024",
    publicId: "AD-4808",
    score: "0.71",
  },
  {
    typo: "Sony A7 lV",
    resolved: "Sony A7 IV Creator Kit with 28-70mm",
    publicId: "AD-4795",
    score: "0.84",
  },
] as const;

export function SearchTypoWidget() {
  const [index, setIndex] = useState(0);
  const active = CASES[index] ?? CASES[0];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
        <span className="flex items-center gap-1.5 rounded-md border border-border/70 bg-muted/60 px-2.5 py-1.5 text-foreground">
          <Search aria-hidden="true" className="size-3.5 text-muted-foreground" />
          {active.typo}
        </span>
        <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-600 dark:text-emerald-400">
          {active.resolved}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="rounded border border-border/60 bg-muted/40 px-1.5 py-0.5 font-mono">
          word_similarity = {active.score}
        </span>
        <span className="font-mono">{active.publicId}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto h-7 px-2 text-xs"
          onClick={() => setIndex((index + 1) % CASES.length)}
        >
          Try another typo
        </Button>
      </div>
      {/* aria-live so keyboard/screen-reader users hear each resolution */}
      <p aria-live="polite" className={cn("sr-only")}>
        Query {active.typo} resolved to {active.resolved}
      </p>
    </div>
  );
}
