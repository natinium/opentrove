import { OPENTROVE_BRAND, OPENTROVE_VERSION } from "@opentrove/core";
import { OPENTROVE_MCP_NAME } from "@opentrove/mcp";
import { Boxes, Gem, ShieldCheck, Sparkles, Star } from "lucide-react";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const tokenSwatches = [
  { name: "background / nebula", className: "bg-background border-border", hex: "#000008" },
  { name: "card / nebula", className: "bg-card border-border", hex: "#080523" },
  { name: "primary / aurora", className: "bg-primary", hex: "#4F46E5" },
  { name: "accent-foreground", className: "bg-accent-foreground", hex: "#C7D2FE" },
  { name: "ring / amethyst", className: "bg-ring", hex: "#7548D2" },
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <OpenTroveLogo withWordmark />
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="hidden sm:inline-flex">
              {OPENTROVE_VERSION}
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Deep Nebula hero */}
        <section className="nebula-gradient nebula-stars relative overflow-hidden">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-6 py-20 md:py-28">
            <Badge className="aurora-gradient border-0 text-primary-foreground">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Phase 1 - Monorepo Bootstrap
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
                <a href="https://github.com/natinium/opentrove/tree/main/apps/docs">
                  Read the docs
                </a>
              </Button>
            </div>
          </div>
        </section>

        {/* Monorepo import proof */}
        <section className="mx-auto w-full max-w-6xl px-6 py-12">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1.5">
              <Boxes aria-hidden="true" className="size-3.5" />
              monorepo imports online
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

        {/* Primitives + tokens showcase */}
        <section className="mx-auto grid w-full max-w-6xl gap-6 px-6 pb-16 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-display">
                <Gem aria-hidden="true" className="size-4 text-primary" />
                Deep Nebula tokens
              </CardTitle>
              <CardDescription>
                Royal Cobalt meets Deep Nebula. Toggle the theme to compare light and dark palettes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {tokenSwatches.map((swatch) => (
                <div key={swatch.name} className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={`size-5 shrink-0 rounded-md border ${swatch.className}`}
                  />
                  <span className="font-mono text-xs text-muted-foreground">{swatch.name}</span>
                  <span className="ml-auto font-mono text-xs text-foreground/70">{swatch.hex}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-display">
                <Sparkles aria-hidden="true" className="size-4 text-primary" />
                shadcn/ui primitives
              </CardTitle>
              <CardDescription>
                Button, Badge, Card, Input, and Switch wired to OpenTrove tokens.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                <Button>Default</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="destructive">Destructive</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge>Badge</Badge>
                <Badge variant="secondary">Secondary</Badge>
                <Badge variant="outline">Outline</Badge>
                <Badge variant="destructive">Destructive</Badge>
              </div>
              <input
                type="text"
                placeholder="Search listings..."
                aria-label="Search listings"
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-display">
                <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
                Roadmap
              </CardTitle>
              <CardDescription>
                Eight phases, one phase at a time. Next up: the database and plugin engine.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <Badge className="size-2 rounded-full p-0" aria-hidden="true" />
                  <span className="text-foreground">Phase 1 - Monorepo, tokens, CI/CD</span>
                </li>
                <li className="flex items-center gap-2 text-muted-foreground">
                  <span className="size-2 rounded-full border border-border" aria-hidden="true" />
                  Phase 2 - Neon Postgres + core plugin engine
                </li>
                <li className="flex items-center gap-2 text-muted-foreground">
                  <span className="size-2 rounded-full border border-border" aria-hidden="true" />
                  Phase 3 - Auth, REST API v1, SDK
                </li>
                <li className="flex items-center gap-2 text-muted-foreground">
                  <span className="size-2 rounded-full border border-border" aria-hidden="true" />
                  Phases 4-8 - Storefront, Ops, MCP, Docs, Release
                </li>
              </ol>
            </CardContent>
          </Card>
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
