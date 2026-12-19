import { createOpenAPI } from "fumadocs-openapi/server";

/**
 * The OpenAPI server instance backing the interactive API reference.
 *
 * Reads the deterministic artifact exported from `apps/web`
 * (`pnpm --filter web openapi:export` → `openapi/opentrove.openapi.json`).
 * The relative path resolves from the `apps/docs` working directory — the
 * same directory used by `next build`, `next start`, and the Vitest node
 * loader (`src/__tests__/load-source.mjs`), so the schema is found in every
 * execution context.
 */
export const openapi = createOpenAPI({
  input: ["./openapi/opentrove.openapi.json"],
});
