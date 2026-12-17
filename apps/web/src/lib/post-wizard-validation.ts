"use client";

import type { CategoryItem, ListingCondition } from "@opentrove/client";
/**
 * Post Ad wizard validation: Zod v4 step schemas plus the dynamic category
 * attribute helpers (compile JSONB `attributeSchema` definitions into Zod,
 * transform string inputs into server types, and collect per-field errors).
 */
import { buildCategoryAttributeSchema, type CompiledAttributeSchema } from "@opentrove/core";
import { z } from "zod";

export const LISTING_CONDITIONS: ListingCondition[] = [
  "brand_new",
  "like_new",
  "good",
  "fair",
  "for_parts",
];

export const stepOneSchema = z.object({
  title: z.string().trim().min(6, "Headline needs at least 6 characters").max(160),
  categoryId: z.string().min(1, "Pick a category"),
  condition: z.enum(LISTING_CONDITIONS),
  price: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d+(\.\d{1,2})?$/.test(value), {
      message: "Enter a plain dollar amount (e.g. 1450 or 1450.50)",
    }),
  negotiable: z.boolean(),
  locationId: z.string().min(1, "Pick a location"),
  /** Raw attribute inputs (strings from the form, numbers for numeric). */
  attributes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});

export const stepTwoSchema = z.object({
  description: z.string().trim().min(20, "Describe the item in at least 20 characters").max(5000),
});

export const stepThreeSchema = z.object({
  tier: z.enum(["standard", "featured", "spotlight"]),
});

export type StepOneValues = z.infer<typeof stepOneSchema>;
export type StepTwoValues = z.infer<typeof stepTwoSchema>;
export type StepThreeValues = z.infer<typeof stepThreeSchema>;

/** Compiles a category's attribute definitions into a Zod object schema. */
export function compileAttributes(category: CategoryItem | undefined): CompiledAttributeSchema {
  return buildCategoryAttributeSchema(category?.attributeSchema ?? []);
}

/**
 * Transforms raw (string) attribute inputs into the server's typed values
 * and validates them against the compiled category schema. Returns the
 * typed record plus per-field error messages.
 */
export function validateAttributes(
  category: CategoryItem | undefined,
  raw: Record<string, unknown>,
): { typed: Record<string, unknown>; errors: Record<string, string> } {
  const compiled = compileAttributes(category);
  const typed: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const def of category?.attributeSchema ?? []) {
    const value = raw[def.key];
    if (value === "" || value === undefined || value === null) {
      if (def.required) errors[def.key] = `${def.label} is required`;
      continue;
    }
    if (def.type === "number") {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) {
        errors[def.key] = `${def.label} must be a number`;
        continue;
      }
      typed[def.key] = parsed;
      continue;
    }
    if (def.type === "boolean") {
      typed[def.key] = value === true || value === "true";
      continue;
    }
    typed[def.key] = String(value);
  }

  // Server-side authoritative check: unknown keys are stripped, enums and
  // numeric bounds surface as field errors.
  const result = compiled.safeParse(typed);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !errors[key]) errors[key] = issue.message;
    }
  }
  return { typed: result.success ? result.data : typed, errors };
}

/** USD major units -> cents; "" means "Contact for Price" (null). */
export function priceToCents(price: string): number | null {
  if (price.trim() === "") return null;
  const parsed = Number(price);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : null;
}
