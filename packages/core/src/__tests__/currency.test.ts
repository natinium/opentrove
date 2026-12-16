import { describe, expect, it } from "vitest";

import {
  convertCurrency,
  DEFAULT_CURRENCY_RATES,
  formatOpenTrovePrice,
  OpenTroveCurrencyError,
  supportedCurrencies,
} from "../index";

describe("currency conversion & formatting", () => {
  it("keeps USD as the identity conversion", () => {
    expect(convertCurrency(289900, "USD")).toBe(2899);
    expect(convertCurrency(0, "USD")).toBe(0);
  });

  it("converts to ETB, EUR, and GBP with deterministic rates", () => {
    const usd = 289900; // $2,899.00
    expect(convertCurrency(usd, "ETB")).toBe(2899 * 128.5);
    expect(convertCurrency(usd, "EUR")).toBe(2899 * 0.92);
    expect(convertCurrency(usd, "GBP")).toBe(2899 * 0.79);
  });

  it("rounds to two decimal places deterministically", () => {
    const etb = convertCurrency(199, "ETB"); // $1.99
    expect(etb).toBe(Math.round(1.99 * 128.5 * 100) / 100);
    expect(Number.isFinite(etb)).toBe(true);
  });

  it("honors custom rate tables", () => {
    const rates = { USD: 1, ETB: 100, EUR: 1, GBP: 1 };
    // 5000 cents = $50 -> 50 * 100 ETB/USD = 5,000 ETB.
    expect(convertCurrency(5000, "ETB", rates)).toBe(5000);
  });

  it("throws a typed error for unsupported currencies", () => {
    expect(() => convertCurrency(100, "JPY" as never)).toThrowError(OpenTroveCurrencyError);
    expect(() => convertCurrency(Number.NaN, "USD")).toThrowError(OpenTroveCurrencyError);
  });

  it("formats whole-unit storefront prices with symbols and suffixes", () => {
    expect(formatOpenTrovePrice(289900, "USD")).toBe("$2,899");
    expect(formatOpenTrovePrice(85000, "USD", "/mo")).toBe("$850/mo");
    expect(formatOpenTrovePrice(289900, "ETB")).toBe("ETB 372,522");
    expect(formatOpenTrovePrice(289900, "EUR")).toBe("€2,667");
    expect(formatOpenTrovePrice(289900, "GBP")).toBe("£2,290");
  });

  it("lists the supported currencies", () => {
    expect([...supportedCurrencies()]).toEqual(["USD", "ETB", "EUR", "GBP"]);
    expect(DEFAULT_CURRENCY_RATES.USD).toBe(1);
  });
});
