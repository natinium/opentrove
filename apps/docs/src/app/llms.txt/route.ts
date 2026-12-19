import { docsLlms } from "../../lib/source.ts";

/**
 * `GET /llms.txt` — the AI-ingestion index of the opentrove documentation
 * portal (`text/plain`, Markdown format, one link per page grouped by
 * section). Standard endpoint consumed by LLM agents and coding assistants
 * (Cursor, Claude, ChatGPT) to discover the docs corpus.
 *
 * Prerendered at build time (`force-static`): the corpus rendering needs the
 * full loader context, which is only guaranteed during the build — serving
 * the prerendered file avoids runtime re-initialization on serverless.
 */
export const dynamic = "force-static";

export const GET = async (): Promise<Response> => {
  const served = await docsLlms.serve("/llms.txt");
  if (served) return served;
  return new Response(await docsLlms.index(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
