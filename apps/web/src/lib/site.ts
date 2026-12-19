/**
 * Site-wide constants shared by the storefront shell: docs destination,
 * supported currencies, and navigation models.
 */
import type { SupportedCurrency } from "@opentrove/client";

/** Docs portal URL (configurable per environment; production default). */
export const DOCS_URL =
  process.env.NEXT_PUBLIC_DOCS_URL ?? "https://opentrove-docs.vercel.app/docs";

/** GitHub repository (about / footer). */
export const REPO_URL = "https://github.com/natinium/opentrove";

/** Display currencies offered across the storefront. */
export const CURRENCIES: SupportedCurrency[] = ["USD", "ETB", "EUR", "GBP"];

/** Demo one-click login is visible unless explicitly disabled. */
export const SHOW_DEMO_LOGIN = process.env.NEXT_PUBLIC_SHOW_DEMO_LOGIN !== "false";

/** Shared password for the seeded demo accounts (see `packages/db` seed). */
export const DEMO_LOGIN_PASSWORD = "Demo1234!";
