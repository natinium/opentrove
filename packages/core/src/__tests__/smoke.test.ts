import { describe, expect, it } from "vitest";

import {
  BRAND_GRADIENTS,
  BRAND_TOKENS,
  OPENTROVE_BRAND,
  OPENTROVE_CURRENCIES,
  OPENTROVE_VERSION,
  OpenTroveError,
} from "../index";

describe("@opentrove/core", () => {
  it("exports the opentrove version", () => {
    expect(OPENTROVE_VERSION).toBe("0.2.0-phase2");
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

  it("maps typed domain error codes to HTTP statuses", () => {
    expect(new OpenTroveError("UNAUTHORIZED", "x").status).toBe(401);
    expect(new OpenTroveError("FORBIDDEN", "x").status).toBe(403);
    expect(new OpenTroveError("VALIDATION_ERROR", "x").status).toBe(400);
    expect(new OpenTroveError("RATE_LIMITED", "x").status).toBe(429);
    expect(new OpenTroveError("NOT_FOUND", "x").status).toBe(404);
    expect(new OpenTroveError("PLUGIN_REJECTED", "x").status).toBe(422);
  });
});
