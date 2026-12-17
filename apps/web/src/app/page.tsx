import { OPENTROVE_BRAND, OPENTROVE_VERSION } from "@opentrove/core";
import { OPENTROVE_MCP_NAME } from "@opentrove/mcp";
import { BookOpen, Bot, Boxes, ShieldCheck, Star } from "lucide-react";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const DOCS_URL = "https://opentrove-docs.vercel.app/docs";

const pillars = [
  {
    icon: ShieldCheck,
    title: "Marketplace core",
    description:
      "A plugin-driven trust engine, moderation pipeline, escrow-ready transactions, and hybrid full-text plus typo-tolerant search on Neon Postgres.",
  },
  {
    icon: Boxes,
    title: "Typed API and SDK",
    description:
      "Better Auth with email, phone OTP, API keys, and bearer sessions in front of a typed REST API v1, an OpenAPI 3.1 document, and the @opentrove/client SDK.",
  },
  {
    icon: Bot,
    title: "Agent-first",
    description:
      "A dual-role MCP server for Buyers/Sellers and Admin Ops, plus agent skills following the open agentskills.io SKILL.md standard.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <OpenTroveLogo withWordmark />
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="hidden font-mono sm:inline-flex">
              {OPENTROVE_VERSION}
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="nebula-gradient nebula-stars relative overflow-hidden">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-6 py-20 md:py-28">
            <Badge className="aurora-gradient border-0 text-primary-foreground">
              <Star aria-hidden="true" className="size-3.5" />
              Open-source P2P classifieds
            </Badge>
            <h1 className="font-display max-w-3xl text-4xl leading-tight font-bold tracking-tight text-foreground md:text-6xl">
              Open-source local commerce,{" "}
              <span className="bg-gradient-to-r from-[#C7D2FE] via-[#8B93F8] to-[#7548D2] bg-clip-text text-transparent">
                refined.
              </span>
            </h1>
            <p className="max-w-2xl text-base text-muted-foreground md:text-lg">
              {OPENTROVE_BRAND.tagline} A modular, plugin-driven peer-to-peer classifieds platform:
              storefront, docs portal, typed SDK, dual-role MCP server, and agent skills - all in
              one Turborepo.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="royal-gradient border-0 text-primary-foreground">
                <a href="https://github.com/natinium/opentrove" target="_blank" rel="noreferrer">
                  <Star aria-hidden="true" className="size-4" />
                  Star on GitHub
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-border/60 bg-transparent"
              >
                <a href={DOCS_URL} target="_blank" rel="noreferrer">
                  <BookOpen aria-hidden="true" className="size-4" />
                  Read the docs
                </a>
              </Button>
            </div>
          </div>
        </section>

        {/* Platform pillars */}
        <section className="mx-auto grid w-full max-w-6xl gap-6 px-6 py-16 md:grid-cols-3">
          {pillars.map((pillar) => (
            <Card key={pillar.title}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 font-display">
                  <pillar.icon aria-hidden="true" className="size-4 text-primary" />
                  {pillar.title}
                </CardTitle>
                <CardDescription>{pillar.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </section>

        {/* Project status */}
        <section className="mx-auto w-full max-w-6xl px-6 pb-16">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1.5">
              <Boxes aria-hidden="true" className="size-3.5" />
              monorepo packages online
            </Badge>
            <Badge variant="secondary" className="gap-1.5 font-mono text-xs">
              @opentrove/core
              <span className="font-semibold text-primary">{OPENTROVE_VERSION}</span>
            </Badge>
            <Badge variant="secondary" className="gap-1.5 font-mono text-xs">
              @opentrove/mcp
              <span className="font-semibold text-primary">{OPENTROVE_MCP_NAME}</span>
            </Badge>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 py-6">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 text-sm text-muted-foreground">
          <span>
            (c) 2026 The opentrove Contributors - <span className="text-foreground/80">MIT</span>
          </span>
          <span className="font-mono text-xs">{OPENTROVE_BRAND.repository}</span>
        </div>
      </footer>
    </div>
  );
}
