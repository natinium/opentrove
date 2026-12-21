/**
 * Landing hero: headline, subhead, CTAs, agent-literate chip strip, and
 * the orchestrated `HeroPreview` artifact (real storefront components on
 * the seeded demo data). Server component — the only client island is the
 * preview's category filtering.
 */
import { BookOpen, Boxes, FileText, Rocket, Terminal } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { HeroPreview } from "@/components/landing/hero-preview";
import { Button } from "@/components/ui/button";
import { DOCS_URL } from "@/lib/site";

const DOCS_BASE = DOCS_URL.replace(/\/docs$/, "");

/**
 * Prerender-safe shell for the streamed preview hole: the cards use
 * relative timestamps (`Date.now()` inside `timeAgo`), which is illegal
 * during a static prerender, so the artifact resolves in a Suspense
 * boundary (`cacheComponents` contract). No API calls — just server time.
 */
function HeroPreviewSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-white/15 bg-card shadow-2xl shadow-black/40"
    >
      <div className="h-11 border-b border-border/70 bg-muted/60" />
      <div className="h-9 nebula-gradient opacity-70" />
      <div className="flex flex-col gap-3 p-5">
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((key) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton chips
            <div key={key} className="h-8 w-24 rounded-full bg-muted/60" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, key) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton cards
            <div key={key} className="flex flex-col gap-2 rounded-xl border border-border/60 p-3">
              <div className="aspect-[4/3] w-full rounded-lg bg-muted/60" />
              <div className="h-3 w-1/3 rounded bg-muted/60" />
              <div className="h-4 w-5/6 rounded bg-muted/60" />
              <div className="h-5 w-1/3 rounded bg-muted/60" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HeroSection() {
  return (
    <section className="nebula-gradient nebula-stars relative overflow-hidden border-b border-border/40">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2 lg:items-center">
        <div className="flex flex-col items-start gap-6">
          <h1 className="font-display text-[44px] leading-[1.05] font-bold tracking-tight text-white sm:text-[54px] lg:text-[64px] xl:text-[68px]">
            The open-source classifieds platform that treats{" "}
            <span className="bg-gradient-to-r from-[#C7D2FE] via-[#8B93F8] to-[#7548D2] bg-clip-text text-transparent">
              trust as infrastructure.
            </span>
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-white/70 sm:text-lg">
            Self-hosted marketplace software with Postgres-native search, a risk-scoring trust
            engine, dynamic category schemas, and an MCP-enabled operations plane. Built for local
            commerce — deployable in minutes.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="royal-gradient border-0 text-primary-foreground">
              <Link href="/explore">
                <Rocket aria-hidden="true" className="size-4" />
                Explore the Live Demo
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            >
              <a href={`${DOCS_URL}/getting-started/quick-start`} target="_blank" rel="noreferrer">
                <Terminal aria-hidden="true" className="size-4" />
                Deploy in Five Minutes
              </a>
            </Button>
          </div>

          {/* Agent-literate chip strip: machines are first-class users here */}
          <nav
            aria-label="Agent surfaces"
            className="flex flex-wrap items-center gap-2 pt-1 text-xs"
          >
            <a
              href={`${DOCS_BASE}/llms.txt`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-white/80 transition-colors hover:border-white/40 hover:text-white"
            >
              <FileText aria-hidden="true" className="size-3.5" />
              llms.txt
            </a>
            <a
              href={`${DOCS_URL}/integrations/mcp-server`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-white/80 transition-colors hover:border-white/40 hover:text-white"
            >
              <Boxes aria-hidden="true" className="size-3.5" />
              MCP Server · 25 tools
            </a>
            <a
              href={`${DOCS_URL}/api-reference`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-white/80 transition-colors hover:border-white/40 hover:text-white"
            >
              <BookOpen aria-hidden="true" className="size-3.5" />
              API Reference · 39 paths
            </a>
          </nav>
        </div>

        <Suspense fallback={<HeroPreviewSkeleton />}>
          <HeroPreview />
        </Suspense>
      </div>
    </section>
  );
}
