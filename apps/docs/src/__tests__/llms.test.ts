import { execFileSync, type SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const appRoot = fileURLToPath(new URL("../..", import.meta.url));

const CONTENT_LINKS = [
  "/docs/getting-started/quick-start",
  "/docs/getting-started/user-guide",
  "/docs/architecture/overview",
  "/docs/architecture/plugins",
  "/docs/architecture/trust-engine",
  "/docs/admin/operations-guide",
  "/docs/integrations/mcp-server",
  "/docs/integrations/mobile-sdk",
  "/docs/brand/design-system",
  "/docs/api-reference",
];

const CORPUS_MARKERS = [
  "# Introduction to opentrove",
  "# Quick Start",
  "# User Guide",
  "# Architecture Overview",
  "# Plugin Authoring Guide",
  "# Trust Engine",
  "# opentrove-ops Admin Guide",
  "# Dual-Role MCP Server",
  "# Mobile SDK & Typed Client",
  "# Design System",
];

interface RouteProbe {
  status: number;
  contentType: string;
  bodyLength: number;
  contains: Record<string, boolean>;
}

interface MdProbe {
  status: number;
  contentType: string;
  bodyLength: number;
  markdownIndex: boolean;
  markdownLines: number;
}

/**
 * Invokes the llms.txt / llms-full.txt / md route handlers in a real Node
 * subprocess through the fumadocs-mdx node loader (the macro pipeline is not
 * available inside plain Vitest workers) and reports their responses.
 */
function probeRoutes(): { llms: RouteProbe; full: RouteProbe; md: MdProbe } {
  const options: SpawnSyncOptionsWithStringEncoding = {
    cwd: appRoot,
    encoding: "utf8",
  };

  const stdout = execFileSync(process.execPath, ["src/__tests__/llms-routes-dump.mjs"], options);

  return JSON.parse(stdout) as { llms: RouteProbe; full: RouteProbe; md: MdProbe };
}

describe("AI-ready docs endpoints", () => {
  const { llms, full, md } = probeRoutes();

  it("GET /llms.txt returns 200 text/plain linking every docs page", () => {
    expect(llms.status).toBe(200);
    expect(llms.contentType).toContain("text/plain");
    expect(llms.bodyLength).toBeGreaterThan(3000);
    for (const link of CONTENT_LINKS) {
      expect(llms.contains[link], `llms.txt index missing ${link}`).toBe(true);
    }
  });

  it("GET /llms-full.txt returns the full corpus with every section body", () => {
    expect(full.status).toBe(200);
    expect(full.contentType).toContain("text/plain");
    expect(full.bodyLength).toBeGreaterThan(20_000);
    for (const marker of CORPUS_MARKERS) {
      expect(full.contains[marker], `llms-full.txt missing ${marker}`).toBe(true);
    }
  });

  it("GET /md/<path> serves raw Markdown for a docs page", () => {
    expect(md.status).toBe(200);
    expect(md.contentType).toContain("text/markdown");
    expect(md.markdownIndex).toBe(true);
    // The md store covers the OpenAPI pages too (schema slices).
    expect(md.markdownLines).toBeGreaterThan(50);
  });
});
