/**
 * Dynamic category attribute schema compiler: turns a category's JSONB
 * `attributeSchema` definition array into a strict Zod v4 object schema
 * that validates listing submission payloads.
 */

import type { CategoryAttributeDef } from "@opentrove/db";
import { z } from "zod";
import { OpenTroveError } from "../errors";

/** The compiled attribute schema: strip unknown keys, validate known ones. */
export type CompiledAttributeSchema = z.ZodObject<Record<string, z.ZodTypeAny>>;

/**
 * Compiles JSONB `CategoryAttributeDef[]` into a Zod v4 object schema.
 *
 * - `text`    → `z.string()`
 * - `number`  → `z.number()` with optional `min` / `max`
 * - `select`  → `z.enum(options)` (falls back to `z.string()` when no
 *   options are declared)
 * - `boolean` → `z.boolean()`
 *
 * Optional attributes may be `undefined`; unknown keys are stripped.
 * Definitions with duplicate keys throw a `VALIDATION_ERROR`.
 */
export function buildCategoryAttributeSchema(
  defs: CategoryAttributeDef[],
): CompiledAttributeSchema {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const def of defs) {
    if (def.key in shape) {
      throw OpenTroveError.validation(`Duplicate attribute key "${def.key}" in category schema`);
    }

    let field: z.ZodTypeAny;
    switch (def.type) {
      case "text": {
        field = z.string();
        break;
      }
      case "number": {
        let numeric = z.number();
        if (typeof def.min === "number") {
          numeric = numeric.min(def.min);
        }
        if (typeof def.max === "number") {
          numeric = numeric.max(def.max);
        }
        field = numeric;
        break;
      }
      case "select": {
        const options = def.options ?? [];
        field = options.length > 0 ? z.enum(options as [string, ...string[]]) : z.string();
        break;
      }
      case "boolean": {
        field = z.boolean();
        break;
      }
      default: {
        throw OpenTroveError.validation(
          `Unknown attribute type "${def.type}" for key "${def.key}"`,
        );
      }
    }

    shape[def.key] = def.required ? field : field.optional();
  }

  return z.object(shape);
}

export interface AttributeValidationOk {
  ok: true;
  data: Record<string, unknown>;
}

export interface AttributeValidationFail {
  ok: false;
  issues: Array<{ path: string; message: string }>;
}

export type AttributeValidation = AttributeValidationOk | AttributeValidationFail;

/** Validates an attributes payload against a compiled category schema. */
export function validateListingAttributes(
  schema: CompiledAttributeSchema,
  attributes: Record<string, unknown>,
): AttributeValidation {
  const result = schema.safeParse(attributes);
  if (result.success) {
    return { ok: true, data: result.data as Record<string, unknown> };
  }
  return {
    ok: false,
    issues: result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  };
}
