import { describe, expect, it } from "vitest";

import {
  BRAND_GRADIENTS,
  BRAND_TOKENS,
  defineOpenTroveConfig,
  OPENTROVE_BRAND,
  OPENTROVE_CURRENCIES,
  OPENTROVE_VERSION,
} from "../index.js";

describe("@opentrove/core", () => {
  it("exports the opentrove version", () => {
    expect(OPENTROVE_VERSION).toBe("0.1.0-phase1");
  });

  it("exposes stable brand metadata", () => {
    expect(OPENTROVE_BRAND.name).toBe("opentrove");
    expect(OPENTROVE_BRAND.tagline).toBe("Open-source local commerce, refined.");
  });

  it("declares the Deep Nebula brand token palette", () => {
    expect(BRAND_TOKENS.length).toBeGreaterThan(0);
    const background = BRAND_TOKENS.find((token) => token.name === "background");
    expect(background?.light).toBe("#F7F8FC");
    expect(background?.dark).toBe("#000008");
    const primary = BRAND_TOKENS.find((token) => token.name === "primary");
    expect(primary?.light).toBe("#010094");
    expect(primary?.dark).toBe("#4F46E5");
  });

  it("ships the three brand gradients", () => {
    expect(Object.keys(BRAND_GRADIENTS).sort()).toEqual(["aurora", "nebula", "royal"]);
  });

  it("supports the live multi-currency set", () => {
    expect([...OPENTROVE_CURRENCIES]).toEqual(["USD", "ETB", "EUR", "GBP"]);
  });

  it("returns declarative configs as-is (typed stub)", () => {
    const config = defineOpenTroveConfig({
      name: "opentrove",
      currencies: ["USD", "ETB"],
    });
    expect(config.name).toBe("opentrove");
    expect(config.currencies).toEqual(["USD", "ETB"]);
  });
});
