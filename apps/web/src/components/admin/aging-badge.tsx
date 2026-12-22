"use client";

/**
 * SLA aging badge (9C-5): triple-encoded wait time for queue items —
 * icon + text + tier color per the Deep Nebula status system:
 *   < 15m   neutral (fresh)
 *   15m–1h  amber
 *   1h–24h  orange
 *   > 24h   rose (SLA breach)
 */
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export type AgingTier = "fresh" | "aging" | "late" | "critical";

export function agingTier(minutes: number): AgingTier {
  if (minutes >= 24 * 60) return "critical";
  if (minutes >= 60) return "late";
  if (minutes >= 15) return "aging";
  return "fresh";
}

const TIER_CLASS: Record<AgingTier, string> = {
  fresh: "border-border bg-muted text-muted-foreground",
  aging: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  late: "border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400",
  critical: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
};

const TIER_LABEL: Record<AgingTier, string> = {
  fresh: "fresh",
  aging: "aging",
  late: "late",
  critical: "SLA breach",
};

/** Humanized wait time: "8m", "42m", "3h", "26h". */
export function agingLabel(minutes: number): string {
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h`;
  return `${Math.max(0, Math.floor(minutes))}m`;
}

export function AgingBadge({
  since,
  className,
}: Readonly<{
  /** ISO-8601 timestamp the wait is measured from (SLA clock). */
  since: string | Date | null | undefined;
  className?: string;
}>) {
  if (!since) {
    return (
      <span
        className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}
      >
        <Clock aria-hidden="true" className="size-3.5" />—
      </span>
    );
  }
  const start = typeof since === "string" ? new Date(since) : since;
  const minutes = Math.max(0, Math.floor((Date.now() - start.getTime()) / 60_000));
  const tier = agingTier(minutes);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums",
        TIER_CLASS[tier],
        className,
      )}
      title={`Waiting ${minutes} minutes — ${TIER_LABEL[tier]}`}
    >
      <Clock aria-hidden="true" className="size-3.5" />
      {agingLabel(minutes)}
      <span className="sr-only">{TIER_LABEL[tier]}</span>
    </span>
  );
}
