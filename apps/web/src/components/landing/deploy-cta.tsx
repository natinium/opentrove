/**
 * Final CTA band: the 5-minute, $0 deploy terminal (commands aligned with
 * the README quick start) plus GitHub CTA. Terminal block is a client
 * island only for the copy button.
 */
import { ArrowUpRight, GitBranch } from "lucide-react";
import { CopyButton } from "@/components/landing/copy-button";
import { Button } from "@/components/ui/button";
import { REPO_URL } from "@/lib/site";

const TERMINAL_STEPS = `git clone https://github.com/natinium/opentrove.git
cd opentrove && pnpm install
cp .env.example .env.local        # paste your Neon DATABASE_URL
pnpm db:migrate && pnpm db:seed
pnpm dev                          # http://localhost:3000`;

export function DeployCta() {
  return (
    <section
      aria-labelledby="deploy-heading"
      className="nebula-gradient nebula-stars border-t border-border/40"
    >
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-2 md:items-center md:py-20">
        <div className="flex flex-col items-start gap-5">
          <h2
            id="deploy-heading"
            className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            Five minutes, zero dollars, your marketplace
          </h2>
          <p className="max-w-md text-white/70">
            Clone, seed against a free Neon branch, and run. The same stack that powers this demo —
            storefront, REST API, docs portal, MCP server, and the ops plane.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="royal-gradient border-0 text-primary-foreground">
              <a href={REPO_URL} target="_blank" rel="noreferrer">
                <GitBranch aria-hidden="true" className="size-4" />
                Star and fork on GitHub
              </a>
            </Button>
            <a
              href="https://vercel.com/new"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-sm font-medium text-white/80 transition-colors hover:text-white"
            >
              Deploy to Vercel
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-white/15 bg-black/40 shadow-2xl shadow-black/40">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <span className="font-mono text-[11px] text-white/60">terminal</span>
            <span className="text-white/60">
              <CopyButton value={TERMINAL_STEPS} label="Deploy commands" />
            </span>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-emerald-300">
            <code>
              {TERMINAL_STEPS.split("\n").map((line) => (
                <span key={line} className="block">
                  <span className="select-none text-white/40">$ </span>
                  {line}
                </span>
              ))}
            </code>
          </pre>
        </div>
      </div>
    </section>
  );
}
