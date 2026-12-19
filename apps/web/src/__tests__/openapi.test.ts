// @vitest-environment node
/**
 * OpenAPI 3.1 contract verification for `GET /api/v1/openapi.json`.
 *
 * Runs fully in-process (compiles the same Zod schemas the routes use);
 * asserts the document version, security schemes, full route coverage,
 * and that every generated reference resolves inside
 * `#/components/schemas/` (no stray `#/$defs/` Zod artifacts, no root
 * `$schema` keyword on Schema Objects).
 */
import { describe, expect, it } from "vitest";
import { GET as openapiGet } from "@/app/api/v1/openapi.json/route";
import { buildOpenApiDocument } from "@/lib/api/openapi";

const EXPECTED_PATHS = [
  "/api/v1/health",
  "/api/v1/listings",
  "/api/v1/listings/{id}",
  "/api/v1/listings/{id}/boost",
  "/api/v1/listings/{id}/report",
  "/api/v1/categories",
  "/api/v1/locations",
  "/api/v1/currencies/rates",
  "/api/v1/announcements/active",
  "/api/v1/favorites",
  "/api/v1/favorites/{listingId}",
  "/api/v1/conversations",
  "/api/v1/conversations/{id}/messages",
  "/api/v1/me",
  "/api/v1/me/preferences",
  "/api/v1/uploads/token",
  "/api/v1/uploads",
  "/api/v1/admin/overview",
  "/api/v1/admin/listings",
  "/api/v1/admin/moderation",
  "/api/v1/admin/moderation/{id}/decide",
  "/api/v1/admin/moderation/bulk",
  "/api/v1/admin/users",
  "/api/v1/admin/users/{id}",
  "/api/v1/admin/users/{id}/kyc",
  "/api/v1/admin/users/{id}/ban",
  "/api/v1/admin/users/{id}/revoke-sessions",
  "/api/v1/admin/categories",
  "/api/v1/admin/categories/{id}",
  "/api/v1/admin/reports",
  "/api/v1/admin/reports/{id}",
  "/api/v1/admin/transactions",
  "/api/v1/admin/audit-logs",
  "/api/v1/admin/webhooks",
  "/api/v1/admin/webhooks/{id}",
  "/api/v1/admin/webhooks/{id}/ping",
  "/api/v1/admin/settings",
  "/api/v1/admin/announcements",
  "/api/v1/plugins/{pluginId}/{path}",
];

/** Walks a JSON tree; asserts no Zod `$defs` pointers or `$schema` roots. */
function assertNoZodArtifacts(node: unknown): void {
  if (typeof node === "string") {
    expect(node.startsWith("#/$defs/")).toBe(false);
    return;
  }
  if (Array.isArray(node)) {
    for (const entry of node) assertNoZodArtifacts(entry);
    return;
  }
  if (node && typeof node === "object") {
    const record = node as Record<string, unknown>;
    expect(record.$schema).toBeUndefined();
    expect(record.$defs).toBeUndefined();
    for (const value of Object.values(record)) {
      assertNoZodArtifacts(value);
    }
  }
}

/** Collects every `$ref` string in the tree. */
function collectRefs(node: unknown, refs: string[] = []): string[] {
  if (typeof node === "string") {
    if (node.startsWith("#/")) refs.push(node);
    return refs;
  }
  if (Array.isArray(node)) {
    for (const entry of node) collectRefs(entry, refs);
    return refs;
  }
  if (node && typeof node === "object") {
    for (const value of Object.values(node as Record<string, unknown>)) {
      collectRefs(value, refs);
    }
  }
  return refs;
}

describe("openapi 3.1 document", () => {
  const doc = buildOpenApiDocument() as Record<string, unknown>;

  interface OperationLike {
    security?: Array<Record<string, string[]>>;
    parameters?: Array<{ name: string; in: string }>;
  }

  function operationAt(path: string, method: string): OperationLike {
    const paths = doc.paths as Record<string, Record<string, OperationLike>>;
    const op = paths[path]?.[method];
    if (!op) {
      throw new Error(`missing documented operation ${method.toUpperCase()} ${path}`);
    }
    return op;
  }

  it("is served by the route handler as openapi 3.1.0", async () => {
    const response = await openapiGet();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { openapi: string };
    expect(body.openapi).toBe("3.1.0");
  });

  it("declares the three auth security schemes", () => {
    const components = doc.components as {
      securitySchemes: Record<string, { type: string } | undefined>;
    };
    expect(components.securitySchemes.cookieAuth?.type).toBe("apiKey");
    expect(components.securitySchemes.bearerAuth?.type).toBe("http");
    expect(components.securitySchemes.apiKeyAuth?.type).toBe("apiKey");
  });

  it("documents every /api/v1/* route", () => {
    const paths = Object.keys(doc.paths as Record<string, unknown>);
    for (const expected of EXPECTED_PATHS) {
      expect(paths).toContain(expected);
    }
  });

  it("protects private and admin routes with security requirements", () => {
    expect(operationAt("/api/v1/health", "get").security).toBeUndefined();
    expect(operationAt("/api/v1/listings", "get").security).toBeUndefined();
    expect(operationAt("/api/v1/listings", "post").security).toEqual([
      { cookieAuth: [] },
      { bearerAuth: [] },
      { apiKeyAuth: [] },
    ]);
    expect(operationAt("/api/v1/admin/overview", "get").security).toBeTruthy();
  });

  it("compiles query parameters from the route Zod schemas", () => {
    const names = (operationAt("/api/v1/listings", "get").parameters ?? []).map((p) => p.name);
    for (const expected of [
      "q",
      "category",
      "location",
      "minPrice",
      "maxPrice",
      "sort",
      "limit",
      "cursor",
    ]) {
      expect(names).toContain(expected);
    }
  });

  it("emits only resolvable #/components/schemas references", () => {
    assertNoZodArtifacts(doc);
    const schemas = (doc.components as { schemas: Record<string, unknown> }).schemas;
    const refs = collectRefs(doc);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      const name = ref.replace("#/components/schemas/", "");
      expect(schemas[name]).toBeDefined();
    }
    expect(schemas.Envelope).toBeDefined();
    expect(schemas.ErrorEnvelope).toBeDefined();
  });
});
