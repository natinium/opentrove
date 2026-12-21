"use client";

/**
 * Interactive 4-tab code showcase: platform config, MCP client wiring, the
 * typed SDK, and the llms.txt agent surface. Lightweight styled `<pre>`
 * blocks (no Shiki bundle), each with a one-click copy button.
 */
import { useState } from "react";
import { CopyButton } from "@/components/landing/copy-button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DOCS_URL, REPO_URL } from "@/lib/site";

const TABS = [
  {
    id: "config",
    label: "opentrove.config.ts",
    code: `import { defineConfig, trustEnginePlugin } from "@opentrove/core";
import { escrowPlugin } from "@opentrove/plugin-escrow";

export default defineConfig({
  brand: { name: "Addis Market", currencies: ["USD", "ETB"] },
  trustEnginePlugin({ scamKeywords: ["gift cards", "no returns"] }),
  plugins: [escrowPlugin({ provider: "chapa" })],
  categories: {
    vehicles: {
      attributeSchema: [
        { key: "year", type: "number", filterable: true },
        { key: "mileage", type: "text" },
      ],
    },
  },
});`,
    file: "opentrove.config.ts",
  },
  {
    id: "mcp",
    label: "MCP Client (Claude / Cursor)",
    code: `{
  "mcpServers": {
    "opentrove": {
      "type": "http",
      "url": "https://your-app.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer ot_live_…"   // user or admin API key
      }
    }
  }
}

// 25 tools: 12 user (search, post, chat, trust) ·
// 11 admin (moderate, ban, announce, settings) · 2 plugin-contributed
// 5 resources: opentrove://listings, opentrove://reports, …`,
    file: "mcp.json",
  },
  {
    id: "sdk",
    label: "@opentrove/client SDK",
    code: `import { createOpenTroveClient } from "@opentrove/client";

const opentrove = createOpenTroveClient({
  baseUrl: "https://your-app.vercel.app",
  auth: { bearer: session.jwt },
});

// Hybrid search with dynamic attribute facets
const page = await opentrove.listings.search({
  q: "MacBook",
  category: "electronics",
  attributes: { storage: { eq: "48GB Unified / 1TB SSD" } },
  sort: "relevance",
  limit: 12,
});

for (const listing of page.items) {
  console.log(listing.title, listing.riskScore, listing.priceCents);
}`,
    file: "search.ts",
  },
  {
    id: "llms",
    label: "curl llms.txt",
    code: `# Give your agent the whole manual in one request
curl -s https://opentrove-docs.vercel.app/llms.txt

# OpenTrove — open-source classifieds platform
# > Docs: /docs/getting-started/quick-start
# > API:  39 OpenAPI paths (OpenAPI 3.1 at /api/v1/openapi.json)
# > MCP:  25 tools over Streamable HTTP at /api/mcp
# …

curl -s https://opentrove-docs.vercel.app/llms-full.txt \\
  --output opentrove-corpus.md   # 7.3 MB full corpus`,
    file: "terminal",
  },
] as const;

export function CodeShowcase() {
  const [active, setActive] = useState<string>(TABS[0].id);

  return (
    <section aria-labelledby="code-heading" className="border-y border-border/60 bg-muted/30">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="code-heading"
            className="font-display text-3xl font-bold tracking-tight sm:text-4xl"
          >
            Extend it from one file
          </h2>
          <p className="mt-3 text-muted-foreground">
            Plugins, agents, and integrations all speak the same typed contracts. Copy any block and
            it works against your deployment.
          </p>
        </div>

        <Tabs value={active} onValueChange={setActive} className="mx-auto mt-8 max-w-4xl">
          <TabsList aria-label="Code examples" className="h-auto w-full flex-wrap justify-start">
            {TABS.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} className="font-mono text-xs">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map((tab) => (
            <TabsContent key={tab.id} value={tab.id}>
              <div className="relative overflow-hidden rounded-xl border border-border/70 bg-card">
                <div className="flex items-center justify-between border-b border-border/70 bg-muted/40 px-4 py-2">
                  <span className="font-mono text-[11px] text-muted-foreground">{tab.file}</span>
                  <CopyButton value={tab.code} label={tab.file} />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
                  <code>{tab.code}</code>
                </pre>
              </div>
            </TabsContent>
          ))}
        </Tabs>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Full guides in the{" "}
          <a
            href={`${DOCS_URL}/integrations/mcp-server`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary hover:underline"
          >
            MCP integration docs
          </a>{" "}
          and the{" "}
          <a
            href={`${REPO_URL}/tree/main/packages`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary hover:underline"
          >
            packages workspace
          </a>
          .
        </p>
      </div>
    </section>
  );
}
