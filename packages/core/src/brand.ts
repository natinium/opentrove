/**
 * OpenTrove brand constants: version metadata, the Deep Nebula + Royal
 * Cobalt design tokens, and the supported currency set. Pure constants —
 * safe to import from client components without pulling in the database.
 */

/** Version of the opentrove platform contract (Phase 2). */
export const OPENTROVE_VERSION = "0.2.0-phase2" as const;

/** Stable brand metadata for opentrove apps, docs, and SDK surfaces. */
export const OPENTROVE_BRAND = {
  name: "opentrove",
  tagline: "Open-source local commerce, refined.",
  license: "MIT",
  repository: "https://github.com/natinium/opentrove",
} as const;

/** Currencies supported by the live multi-currency converter. */
export const OPENTROVE_CURRENCIES = ["USD", "ETB", "EUR", "GBP"] as const;
export type OpenTroveCurrency = (typeof OPENTROVE_CURRENCIES)[number];

/**
 * A single named design token from the OpenTrove "Deep Nebula + Royal
 * Cobalt" design system, paired across light and dark themes.
 */
export interface BrandToken {
  /** shadcn/ui CSS variable name, without the leading `--`. */
  name: string;
  /** Light theme value (default `:root`). */
  light: string;
  /** Dark theme value (Deep Nebula `.dark`). */
  dark: string;
  /** Where the token is used across the platform. */
  usage: string;
}

/** The canonical OpenTrove design tokens (Deep Nebula + Royal Cobalt). */
export const BRAND_TOKENS: readonly BrandToken[] = [
  { name: "background", light: "#F7F8FC", dark: "#000008", usage: "App canvas" },
  { name: "foreground", light: "#09090B", dark: "#F8FAFC", usage: "Primary text" },
  { name: "primary", light: "#010094", dark: "#4F46E5", usage: "Royal Cobalt / Aurora actions" },
  { name: "secondary", light: "#EEF2FF", dark: "#13113A", usage: "Subtle surfaces and chips" },
  { name: "muted", light: "#F1F5F9", dark: "#11102E", usage: "Quiet backgrounds" },
  { name: "accent", light: "#EEF2FF", dark: "#1A1652", usage: "Highlights and hovers" },
  {
    name: "accent-foreground",
    light: "#261598",
    dark: "#C7D2FE",
    usage: "Text on accent surfaces",
  },
  { name: "destructive", light: "#E11D48", dark: "#F43F5E", usage: "Destructive actions" },
  { name: "border", light: "#E2E8F0", dark: "rgba(255, 255, 255, 0.12)", usage: "Hairlines" },
  { name: "input", light: "#CBD5E1", dark: "rgba(255, 255, 255, 0.18)", usage: "Form controls" },
  { name: "ring", light: "#261598", dark: "#7548D2", usage: "Focus rings" },
  { name: "card", light: "#FFFFFF", dark: "#080523", usage: "Nebula cards" },
  {
    name: "chart-1",
    light: "#010094",
    dark: "#4F46E5",
    usage: "Chart series 1 (primary)",
  },
  { name: "chart-2", light: "#261598", dark: "#7548D2", usage: "Chart series 2" },
  { name: "chart-3", light: "#4F46E5", dark: "#261598", usage: "Chart series 3" },
  { name: "chart-4", light: "#7548D2", dark: "#1A1652", usage: "Chart series 4" },
  { name: "chart-5", light: "#C7D2FE", dark: "#C7D2FE", usage: "Chart series 5 (muted)" },
  {
    name: "chart-6",
    light: "#0891B2",
    dark: "#00E7FF",
    usage: "Chart series 6 (cyan deltas, hover accents)",
  },
] as const;

/** Gradient utilities available across opentrove apps. */
export const BRAND_GRADIENTS = {
  nebula: "linear-gradient(135deg, #000008 0%, #080523 55%, #1A1652 100%)",
  royal: "linear-gradient(135deg, #010094 0%, #261598 45%, #4F46E5 100%)",
  aurora: "linear-gradient(135deg, #4F46E5 0%, #7548D2 50%, #261598 100%)",
} as const;
