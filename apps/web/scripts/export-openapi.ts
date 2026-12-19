/**
 * Exports the live OpenAPI 3.1 document to `apps/docs/openapi/opentrove.openapi.json`.
 *
 * Runs fully in-process: the generator compiles the same Zod v4 schemas the
 * routes validate with — no database, no server, no network. The output is
 * deterministic (no timestamps, stable key order), 2-space formatted with a
 * trailing newline, so the parity test in `apps/web/src/__tests__/` can hold
 * the artifact byte-for-byte against the live generator.
 *
 * Run: `pnpm --filter web openapi:export`
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { buildOpenApiDocument } from "../src/lib/api/openapi";

const target = resolve(import.meta.dirname, "../../docs/openapi/opentrove.openapi.json");

const doc = buildOpenApiDocument();
const paths = Object.keys((doc.paths ?? {}) as Record<string, unknown>);
const schemas =
  (doc.components as { schemas?: Record<string, unknown> } | undefined)?.schemas ?? {};

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(doc, null, 2)}\n`, "utf8");

console.log(`OpenAPI artifact written: ${target}`);
console.log(
  `openapi ${doc.openapi} — ${paths.length} paths, ${Object.keys(schemas).length} schemas`,
);
