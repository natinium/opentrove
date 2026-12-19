/**
 * Smoke-test bootstrap: registers the fumadocs-mdx node loader, invokes the
 * AI docs route handlers (/llms.txt, /llms-full.txt, /md/<path>) in-process,
 * and prints response probes as JSON. Plain ESM JavaScript — this file runs
 * under bare `node`, outside the Vitest transform pipeline.
 *
 * Must be executed with the docs app directory as the working directory.
 */
import { register } from "fumadocs-mdx/node";

register();

const llmsRoute = await import("../app/llms.txt/route.ts");
const fullRoute = await import("../app/llms-full.txt/route.ts");
const mdRoute = await import("../app/md/[[...path]]/route.ts");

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

async function probe(responsePromise, markers) {
  const response = await responsePromise;
  const body = await response.text();
  const contains = {};
  for (const marker of markers) contains[marker] = body.includes(marker);
  return {
    status: response.status,
    contentType: response.headers.get("content-type") ?? "",
    bodyLength: body.length,
    contains,
  };
}

const llms = await probe(llmsRoute.GET(), CONTENT_LINKS);
const full = await probe(fullRoute.GET(), CORPUS_MARKERS);

const mdResponse = await mdRoute.GET(new Request("http://localhost/md/docs"), {
  params: Promise.resolve({ path: ["docs"] }),
});
const mdBody = await mdResponse.text();
const md = {
  status: mdResponse.status,
  contentType: mdResponse.headers.get("content-type") ?? "",
  bodyLength: mdBody.length,
  markdownIndex: mdBody.includes("## The monorepo at a glance"),
  markdownLines: mdBody.split("\n").length,
};

console.log(JSON.stringify({ llms, full, md }));
