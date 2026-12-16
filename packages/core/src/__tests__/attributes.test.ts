import type { CategoryAttributeDef } from "@opentrove/db";
import { describe, expect, it } from "vitest";

import { buildCategoryAttributeSchema, validateListingAttributes } from "../index";

const vehicleDefs: CategoryAttributeDef[] = [
  { key: "year", label: "Year", type: "number", required: true, min: 1960, max: 2027 },
  { key: "mileage", label: "Mileage", type: "text", required: true },
  {
    key: "transmission",
    label: "Transmission",
    type: "select",
    options: ["Automatic", "Manual", "PDK"],
  },
  { key: "warranty", label: "Warranty", type: "boolean" },
];

describe("buildCategoryAttributeSchema (Zod v4)", () => {
  it("compiles the vehicles schema from the seed contract", () => {
    const schema = buildCategoryAttributeSchema(vehicleDefs);
    const result = validateListingAttributes(schema, {
      year: 2024,
      mileage: "1,240 mi",
      transmission: "PDK",
      warranty: false,
    });
    expect(result.ok).toBe(true);
  });

  it("rejects missing required fields", () => {
    const schema = buildCategoryAttributeSchema(vehicleDefs);
    const result = validateListingAttributes(schema, { mileage: "10 km" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const paths = result.issues.map((issue) => issue.path);
      expect(paths).toContain("year");
    }
  });

  it("rejects out-of-range years", () => {
    const schema = buildCategoryAttributeSchema(vehicleDefs);
    for (const year of [1900, 2030]) {
      const result = validateListingAttributes(schema, {
        year,
        mileage: "10 km",
        transmission: "Manual",
      });
      expect(result.ok).toBe(false);
    }
  });

  it("rejects invalid select options", () => {
    const schema = buildCategoryAttributeSchema(vehicleDefs);
    const result = validateListingAttributes(schema, {
      year: 2024,
      mileage: "10 km",
      transmission: "Flappy Paddle",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.path === "transmission")).toBe(true);
    }
  });

  it("rejects wrong types and non-numeric numbers", () => {
    const schema = buildCategoryAttributeSchema(vehicleDefs);
    const result = validateListingAttributes(schema, {
      year: "twenty twenty four",
      mileage: "10 km",
      transmission: "Manual",
      warranty: "yes please",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const paths = result.issues.map((issue) => issue.path);
      expect(paths).toContain("year");
      expect(paths).toContain("warranty");
    }
  });

  it("strips unknown keys and allows omitted optional fields", () => {
    const schema = buildCategoryAttributeSchema(vehicleDefs);
    const result = validateListingAttributes(schema, {
      year: 2024,
      mileage: "10 km",
      mystery: "should be dropped",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).not.toHaveProperty("mystery");
      expect(result.data).not.toHaveProperty("transmission");
    }
  });

  it("throws a typed error for duplicate attribute keys", () => {
    const dupDefs: CategoryAttributeDef[] = [
      { key: "year", label: "Year", type: "number" },
      { key: "year", label: "Year again", type: "number" },
    ];
    expect(() => buildCategoryAttributeSchema(dupDefs)).toThrowError(
      /Duplicate attribute key "year"/,
    );
  });
});
