import { docsLlms } from "../../lib/source.ts";

/**
 * `GET /llms-full.txt` — the full documentation corpus rendered as Markdown
 * (`text/plain`): every docs page plus the bundled OpenAPI schema of every
 * API reference page, in one request so an LLM agent can ingest OpenTrove
 * docs wholesale.
 *
 * Prerendered at build time (`force-static`) for the same reason as
 * `/llms.txt` — the corpus render requires the build-time loader context.
 */
export const dynamic = "force-static";

export const GET = async (): Promise<Response> => {
  const served = await docsLlms.serve("/llms-full.txt");
  if (served) return served;
  return new Response(await docsLlms.full(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
