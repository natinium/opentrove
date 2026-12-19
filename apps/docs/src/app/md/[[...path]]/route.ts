import type { NextRequest } from "next/server";

import { docsLlms } from "../../../lib/source.ts";

/**
 * `GET /md/<path>` — raw Markdown for any documentation artifact.
 *
 * - `/md/docs/integrations/mcp-server` → the Markdown body of that page
 * - `/md/llms.txt` / `/md/llms-full.txt` → the AI index / full corpus
 *
 * Backed by `docsLlms.serve()`, the same store that powers `/llms.txt`.
 * The `src/proxy.ts` of this app rewrites requests carrying
 * `Accept: text/markdown` here transparently, so agents that ask for
 * Markdown negotiation get clean docs instead of HTML.
 *
 * Every store path is prerendered at build time (`force-static` +
 * `generateStaticParams` over `docsLlms.files()`) — the corpus render
 * requires the build-time loader context.
 */
export const dynamic = "force-static";

export async function generateStaticParams(): Promise<Array<{ path: string[] }>> {
  const files = await docsLlms.files();
  return files.map((file) => ({ path: file.replace(/^\//, "").split("/") }));
}

export const GET = async (
  _request: NextRequest,
  ctx: { params: Promise<{ path?: string[] }> },
): Promise<Response> => {
  const { path } = await ctx.params;
  const joined = `/${(path ?? []).join("/")}`;
  const target = joined.endsWith(".md") || joined.endsWith(".txt") ? joined : `${joined}.md`;
  const file = await docsLlms.serve(target);
  if (!file) return new Response("Not found", { status: 404 });
  return file;
};
