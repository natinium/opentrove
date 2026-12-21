/**
 * Architecture bento grid: six cards, each one a real OpenTrove capability
 * with a visual or code artifact. Server component; the search card hosts
 * a small client island (`SearchTypoWidget`).
 */
import {
  BadgeCheck,
  Boxes,
  Database,
  FileCode2,
  Plug,
  ShieldAlert,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { SearchTypoWidget } from "@/components/landing/search-typo-widget";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DOCS_URL, REPO_URL } from "@/lib/site";

const SNIPPET_PLUGIN = `// opentrove.config.ts
import { defineConfig } from "@opentrove/core";

export default defineConfig({
  trustEnginePlugin({
    scamKeywords: ["gift cards", "no returns"],
  }),
  plugins: [
    escrowPlugin({ provider: "chapa" }),
    deliveryQuotePlugin(),
  ],
  onListingPublish: async ({ listing, db }) => {
    await notifyWatchers(db, listing);
  },
});`;

const SNIPPET_MCP = `{
  "tools": 25,            // 12 user + 11 admin + 2 plugin
  "resources": 5,         // opentrove:// URIs
  "transport": "streamable-http",
  "endpoint": "https://your-app.vercel.app/api/mcp",
  "auth": "Bearer <api-key>"
}`;

const SNIPPET_MEDIA = `POST /api/v1/listings/media/presign
→ { "uploadUrl": "https://blob.vercel-storage.com/…", "expiresIn": 900 }

PUT <uploadUrl>            // browser → Blob, direct
0 bytes of image payload ever touch the Next.js server`;

export function BentoGrid() {
  return (
    <section
      aria-labelledby="architecture-heading"
      className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="architecture-heading"
          className="font-display text-3xl font-bold tracking-tight sm:text-4xl"
        >
          Every subsystem is a library-grade building block
        </h2>
        <p className="mt-3 text-muted-foreground">
          Search, trust, schemas, plugins, agents, and media — each ships as a versioned package you
          can run, fork, or replace.
        </p>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* 1 · Postgres hybrid search */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <Database aria-hidden="true" className="size-5 text-primary" />
              Postgres-native hybrid search
            </CardTitle>
            <CardDescription>
              <span className="font-mono text-xs">tsvector</span> + GIN for exact full-text,{" "}
              <span className="font-mono text-xs">pg_trgm</span> for typo recovery, JSONB GIN for
              dynamic facets — zero external search service. Server-side P50: 0.30 ms exact, 6.15 ms
              fuzzy at 1,000 listings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SearchTypoWidget />
          </CardContent>
        </Card>

        {/* 2 · Trust engine */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <ShieldAlert aria-hidden="true" className="size-5 text-primary" />
              Risk-gated trust engine
            </CardTitle>
            <CardDescription>
              Every ad is scored 0–100 on publish: scam keywords, price anomaly vs category median,
              duplicate clusters via trigram similarity.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <ShieldAlert aria-hidden="true" className="size-3.5 text-rose-500" />
                  <span className="font-mono">AD-4777</span> flagged
                </span>
                <span className="font-mono tabular-nums text-rose-500">8 / 100</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label="Risk score 8 of 100, flagged"
              >
                <div className="h-full w-[8%] rounded-full bg-rose-500" />
              </div>
              <p className="text-[11px] text-muted-foreground">
                wire-transfer keyword, WhatsApp-only contact, 93% below category median
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <BadgeCheck aria-hidden="true" className="size-3.5 text-emerald-500" />
                  <span className="font-mono">AD-4821</span> verified seller
                </span>
                <span className="font-mono tabular-nums text-emerald-500">98 / 100</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label="Risk score 98 of 100, clean"
              >
                <div className="h-full w-[98%] rounded-full bg-emerald-500" />
              </div>
              <p className="text-[11px] text-muted-foreground">
                measured precision 1.000, recall 0.880 on the adversarial set
              </p>
            </div>
          </CardContent>
        </Card>

        {/* 3 · Dynamic category schemas */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <FileCode2 aria-hidden="true" className="size-5 text-primary" />
              Dynamic category schemas
            </CardTitle>
            <CardDescription>
              JSONB <span className="font-mono text-xs">attributeSchema</span> compiles to Zod at
              runtime: posting forms, validation, and explore facets all derive from one definition
              — no code changes per category.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-xs">
            <div className="rounded-lg border border-border/70 bg-muted/40 p-3 font-mono">
              <p className="text-muted-foreground">electronics.attributeSchema</p>
              <p className="mt-1 text-foreground">
                storage: select · battery_health: number · warranty: text
              </p>
            </div>
            <Link
              href="/explore?category=electronics"
              className="text-xs font-medium text-primary hover:underline"
            >
              See the generated facets on Electronics
            </Link>
          </CardContent>
        </Card>

        {/* 4 · Plugin engine */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <Plug aria-hidden="true" className="size-5 text-primary" />
              Declarative plugin engine
            </CardTitle>
            <CardDescription>
              Lifecycle hooks, extra MCP tools, and custom trust rules — wired in one typed config
              file.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-lg border border-border/70 bg-muted/40 p-3 font-mono text-[11px] leading-relaxed">
              <code>{SNIPPET_PLUGIN}</code>
            </pre>
          </CardContent>
        </Card>

        {/* 5 · MCP server */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <Boxes aria-hidden="true" className="size-5 text-primary" />
              Dual-role MCP server
            </CardTitle>
            <CardDescription>
              Claude, Cursor, or any MCP client operates the marketplace — user tools and admin
              tools separated by API-key roles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-lg border border-border/70 bg-muted/40 p-3 font-mono text-[11px] leading-relaxed">
              <code>{SNIPPET_MCP}</code>
            </pre>
          </CardContent>
        </Card>

        {/* 6 · Presigned media (wide card to complete the grid) */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <UploadCloud aria-hidden="true" className="size-5 text-primary" />
              Direct presigned media
            </CardTitle>
            <CardDescription>
              Photos go browser-to-blob with Vercel Blob v2 presigned PUTs. The serverless layer
              validates, signs, and never proxies image bytes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-lg border border-border/70 bg-muted/40 p-3 font-mono text-[11px] leading-relaxed">
              <code>{SNIPPET_MEDIA}</code>
            </pre>
          </CardContent>
        </Card>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Dig into all of it in the{" "}
        <a
          href={DOCS_URL}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary hover:underline"
        >
          documentation portal
        </a>{" "}
        or the{" "}
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary hover:underline"
        >
          source tree
        </a>
        .
      </p>
    </section>
  );
}
