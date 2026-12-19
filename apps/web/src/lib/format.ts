"use client";

import type { SupportedCurrency } from "@opentrove/client";
/**
 * Storefront formatting helpers: live currency conversion over the API rate
 * feed, relative timestamps, and label maps for listing conditions and
 * moderation statuses.
 */
import { formatOpenTrovePrice } from "@opentrove/core";

/** Live rate table keyed by currency code (see `useCurrencyRates`). */
export type RateTable = Record<string, number> | undefined;

/** Formats a USD-cent price in the user's display currency. */
export function formatPrice(
  usdCents: number | null,
  currency: SupportedCurrency,
  rates: RateTable,
  suffix = "",
): string {
  if (usdCents === null) return "Contact for Price";
  const table = rates && rates[currency] !== undefined ? rates : undefined;
  return formatOpenTrovePrice(
    usdCents,
    currency,
    suffix,
    // The core helper falls back to its deterministic default rates when
    // no live table is supplied yet (initial render / offline).
    (table as Record<SupportedCurrency, number>) ?? undefined,
  );
}

/** Compact relative time ("3h ago") for chat and feed timestamps. */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 45) return "just now";
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, secondsInUnit] of units) {
    if (seconds >= secondsInUnit) {
      return formatter.format(-Math.round(seconds / secondsInUnit), unit);
    }
  }
  return "just now";
}

/** Long-form member date ("Member since Mar 2025"). */
export function memberSince(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export const CONDITION_LABELS: Record<string, string> = {
  brand_new: "Brand New",
  new: "New",
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
  for_parts: "For Parts",
  not_applicable: "N/A",
};

export function conditionLabel(condition: string): string {
  return CONDITION_LABELS[condition] ?? condition;
}

/** Badge tone per listing status (My Listings tab). */
export const STATUS_STYLES: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  pending: "bg-amber-500/15 text-amber-500 border border-amber-500/30",
  approved: "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30",
  flagged: "bg-rose-500/15 text-rose-500 border border-rose-500/30",
  rejected: "bg-rose-500/15 text-rose-500 border border-rose-500/30",
  sold: "bg-sky-500/15 text-sky-500 border border-sky-500/30",
  expired: "bg-muted text-muted-foreground",
  paused: "bg-muted text-muted-foreground",
};

/** Initials for avatar fallbacks. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Human trust bucket for the seller card ("Pristine", "Solid", …). */
export function trustLabel(score: number): string {
  if (score >= 95) return "Pristine";
  if (score >= 85) return "Solid";
  if (score >= 70) return "Established";
  if (score >= 50) return "Building";
  return "High Risk";
}
