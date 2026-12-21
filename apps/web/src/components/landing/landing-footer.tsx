/**
 * Landing footer: organized links (Explore, Docs, Brand Kit, API
 * Reference, llms.txt, GitHub) plus the MIT line. The agent-literate
 * surfaces (`llms.txt`, `llms-full.txt`) are first-class links (cal.com
 * pattern) — machines read this repo too.
 */
import Link from "next/link";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { DOCS_URL, REPO_URL } from "@/lib/site";

const DOCS_BASE = DOCS_URL.replace(/\/docs$/, "");

export function LandingFooter() {
  return (
    <footer className="border-t border-border/60 bg-muted/30">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="flex flex-col gap-3">
          <OpenTroveLogo withWordmark className="size-7" />
          <p className="max-w-xs text-sm text-muted-foreground">
            The open-source classifieds platform that treats trust as infrastructure. MIT licensed,
            self-hostable in minutes.
          </p>
        </div>

        <nav aria-label="Product" className="flex flex-col gap-2 text-sm">
          <p className="font-medium text-foreground">Product</p>
          <Link
            href="/explore"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Explore marketplace
          </Link>
          <a
            href={DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Documentation
          </a>
          <a
            href={`${DOCS_URL}/api-reference`}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            API reference
          </a>
          <Link
            href="/brand"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Brand kit
          </Link>
        </nav>

        <nav aria-label="For AI agents" className="flex flex-col gap-2 text-sm">
          <p className="font-medium text-foreground">For AI agents</p>
          <a
            href={`${DOCS_BASE}/llms.txt`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            llms.txt
          </a>
          <a
            href={`${DOCS_BASE}/llms-full.txt`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            llms-full.txt
          </a>
          <a
            href={`${DOCS_URL}/integrations/mcp-server`}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            MCP server
          </a>
        </nav>

        <nav aria-label="Project" className="flex flex-col gap-2 text-sm">
          <p className="font-medium text-foreground">Project</p>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            GitHub
          </a>
          <a
            href={`${REPO_URL}/blob/main/BENCHMARKS.md`}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Benchmarks
          </a>
          <a
            href={`${REPO_URL}/blob/main/CASE_STUDY.md`}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Case study
          </a>
        </nav>
      </div>
      <div className="border-t border-border/60">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <p>MIT licensed. Built with Next.js 16, Neon Postgres, and Better Auth.</p>
          <p>opentrove contributors</p>
        </div>
      </div>
    </footer>
  );
}
