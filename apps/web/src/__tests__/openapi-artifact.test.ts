// @vitest-environment node
/**
 * OpenAPI artifact parity: the deterministic artifact exported to the docs
 * portal (`apps/docs/openapi/opentrove.openapi.json`) must match the live
 * generator byte-for-byte. Any route or schema change in `apps/web` fails
 * here until `pnpm --filter web openapi:export` re-exports the artifact —
 * the docs portal can never drift out of sync with the API.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { buildOpenApiDocument } from "@/lib/api/openapi";

const artifactPath = fileURLToPath(
  new URL("../../../../apps/docs/openapi/opentrove.openapi.json", import.meta.url),
);

describe("OpenAPI artifact parity (apps/docs)", () => {
  const live = buildOpenApiDocument() as Record<string, unknown>;
  const artifact = JSON.parse(readFileSync(artifactPath, "utf8")) as Record<string, unknown>;

  it("matches the live generator exactly", () => {
    expect(artifact).toEqual(live);
  });

  it("is a complete OpenAPI 3.1 document with all 43 paths", () => {
    expect(artifact.openapi).toBe("3.1.0");
    const paths = Object.keys((artifact.paths ?? {}) as Record<string, unknown>);
    expect(paths.length).toBe(43);
    expect(paths).toContain("/api/v1/health");
    expect(paths).toContain("/api/v1/listings");
    // 9C-4 duplicate-detection report.
    expect(paths).toContain("/api/v1/admin/listings/similar");
    // 9C-5 assignment endpoint.
    expect(paths).toContain("/api/v1/admin/moderation/{id}/assign");
    // 9C-6 attribute-impact report.
    expect(paths).toContain("/api/v1/admin/categories/{id}/impact");
    // Phase 5 admin safeguard endpoints stay documented.
    expect(paths).toContain("/api/v1/admin/users/{id}/revoke-sessions");
    expect(paths).toContain("/api/v1/admin/users/{id}/sessions/{sessionId}");
    expect(paths).toContain("/api/v1/admin/users/{id}/ban");
    // Phase 6 MCP transport note is present.
    expect((artifact.info as { description: string }).description).toContain("/api/mcp");
  });

  it("documents the moderation decision contract including unfeature", () => {
    const components = artifact.components as { schemas?: Record<string, unknown> };
    const schemas = components?.schemas ?? {};
    const decide = schemas.ModerationDecisionBody as {
      properties?: { action?: { enum?: string[] } };
    };
    expect(decide?.properties?.action?.enum).toContain("unfeature");
    expect(decide?.properties?.action?.enum).toContain("feature");
    // 9C-4: the similar-listings query schema is registered.
    expect(schemas.AdminSimilarQuery).toBeTruthy();
    // 9C-5: the assignment body schema is registered.
    expect(schemas.ModerationAssignBody).toBeTruthy();
    // 9C-6: the impact query schema is registered.
    expect(schemas.CategoryImpactQuery).toBeTruthy();
  });

  it("serializes deterministically (2-space, trailing newline)", () => {
    const raw = readFileSync(artifactPath, "utf8");
    expect(raw.endsWith("\n")).toBe(true);
    expect(raw).toBe(`${JSON.stringify(artifact, null, 2)}\n`);
  });
});
