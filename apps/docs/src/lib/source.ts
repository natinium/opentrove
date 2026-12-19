import { llms, loader } from "fumadocs-core/source";
import { metaSchema, pageSchema } from "fumadocs-core/source/schema";
import { defineDocs } from "fumadocs-mdx/macro";

import { openapi } from "./openapi.ts";
import { docsRoute } from "./shared.ts";

const docs = defineDocs({
  dir: "content/docs",
  docs: {
    schema: pageSchema,
  },
  meta: {
    schema: metaSchema,
  },
});

/** Maps an `/api/v1/*` operation path onto its API reference domain folder. */
function domainOf(opPath: string): string {
  if (opPath.startsWith("/api/v1/admin/webhooks") || opPath.startsWith("/api/v1/plugins")) {
    return "plugins-and-webhooks";
  }
  if (opPath.startsWith("/api/v1/admin")) return "admin-ops";
  if (opPath.startsWith("/api/v1/favorites") || opPath.startsWith("/api/v1/conversations")) {
    return "favorites-and-chat";
  }
  if (opPath.startsWith("/api/v1/me") || opPath.startsWith("/api/v1/uploads")) {
    return "account-and-preferences";
  }
  if (opPath.startsWith("/api/v1/listings")) return "listings";
  return "health-and-catalog";
}

// The docs content plus the interactive OpenAPI reference (one virtual page
// per operation, grouped into the six OpenTrove domains) merged into a
// single page tree under `/docs`.
export const source = loader(
  {
    openapi: await openapi.staticSource({
      baseDir: "api-reference",
      per: "operation",
      groupBy: (entry) => domainOf("path" in entry.item ? entry.item.path : ""),
      name: (entry) => {
        if (!("path" in entry.item)) return "webhook";
        const opPath = entry.item.path.replace(/^\/api\/v1/, "").replace(/\{(\w+)\}/g, "$1");
        return `${opPath.split("/").filter(Boolean).join("-")}-${String(entry.item.method).toLowerCase()}`;
      },
      meta: true,
    }),
    docs: docs.toFumadocsSource(),
  },
  {
    baseUrl: docsRoute,
    plugins: [openapi.loaderPlugin()],
  },
);

export const docsLlms = llms(source, {
  renderPage: async (page) => {
    if (page.type === "openapi") {
      // OpenAPI pages have no MDX body: expose the bundled schema slice so
      // LLM agents ingest the exact machine-readable contract.
      return `# ${page.data.title} (${page.url})

\`\`\`json
${JSON.stringify(page.data.getSchema().bundled, null, 2)}
\`\`\``;
    }
    return `# ${page.data.title} (${page.url})

${await page.data.getText("processed")}`;
  },
});
