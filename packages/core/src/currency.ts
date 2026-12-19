/**
 * Deterministic multi-currency conversion and formatting for the
 * OpenTrove storefront (USD base currency).
 */
import { OPENTROVE_CURRENCIES, type OpenTroveCurrency } from "./brand";

/**
 * Deterministic USD-per-unit rates used across the platform. Deterministic
 * rates keep tests, seeds, and rendered pages stable; swap them at runtime
 * via `defineOpenTroveConfig({ currency: { rates } })` or a future
 * provider that refreshes daily.
 */
export const DEFAULT_CURRENCY_RATES: Record<OpenTroveCurrency, number> = {
  USD: 1,
  ETB: 128.5,
  EUR: 0.92,
  GBP: 0.79,
};

export class OpenTroveCurrencyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenTroveCurrencyError";
  }
}

/** Converts USD cents into a target currency's major units (rounded). */
export function convertCurrency(
  usdCents: number,
  targetCurrency: OpenTroveCurrency,
  rates: Record<OpenTroveCurrency, number> = DEFAULT_CURRENCY_RATES,
): number {
  if (!Number.isFinite(usdCents)) {
    throw new OpenTroveCurrencyError("usdCents must be a finite number");
  }
  const rate = rates[targetCurrency];
  if (rate === undefined) {
    throw new OpenTroveCurrencyError(`Unsupported currency "${targetCurrency}"`);
  }
  const usdMajor = usdCents / 100;
  return Math.round(usdMajor * rate * 100) / 100;
}

const CURRENCY_LOCALE = "en-US";

/** Formats converted major units with the currency's symbol or code. */
export function formatOpenTrovePrice(
  usdCents: number,
  currency: OpenTroveCurrency,
  suffix = "",
  rates: Record<OpenTroveCurrency, number> = DEFAULT_CURRENCY_RATES,
): string {
  const amount = convertCurrency(usdCents, currency, rates);
  // Whole-unit display for the storefront; ETB always renders the code.
  if (currency === "ETB") {
    const formatted = new Intl.NumberFormat(CURRENCY_LOCALE, {
      maximumFractionDigits: 0,
    }).format(amount);
    return `ETB ${formatted}${suffix}`;
  }
  const formatted = new Intl.NumberFormat(CURRENCY_LOCALE, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
  return `${formatted}${suffix}`;
}

/** Lists the supported currency codes. */
export function supportedCurrencies(): readonly OpenTroveCurrency[] {
  return OPENTROVE_CURRENCIES;
}
