"use client";

/**
 * Product landing navigation: logo, anchor links, GitHub, theme toggle,
 * and the primary "Launch Live Demo" CTA. Mobile: Radix Dialog-based
 * `<Sheet>` drawer below `md`. No storefront search, no announcement strip.
 */
import { GitFork, Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DOCS_URL, REPO_URL } from "@/lib/site";

const NAV_LINKS = [
  { label: "Explore", href: "/explore" },
  { label: "Docs", href: DOCS_URL, external: true },
  { label: "Benchmarks", href: "#benchmarks" },
  { label: "Compare", href: "#compare" },
] as const;

export function LandingNav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="opentrove home" className="shrink-0">
          <OpenTroveLogo withWordmark />
        </Link>

        <nav aria-label="Landing" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) =>
            "external" in link && link.external ? (
              <Button
                key={link.label}
                variant="ghost"
                size="sm"
                asChild
                className="text-muted-foreground"
              >
                <a href={link.href} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              </Button>
            ) : (
              <Button
                key={link.label}
                variant="ghost"
                size="sm"
                asChild
                className="text-muted-foreground"
              >
                <Link href={link.href}>{link.label}</Link>
              </Button>
            ),
          )}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="icon" asChild className="hidden sm:inline-flex">
            <a href={REPO_URL} target="_blank" rel="noreferrer" aria-label="GitHub repository">
              <GitFork aria-hidden="true" className="size-4" />
            </a>
          </Button>
          <ThemeToggle />
          <Button asChild size="sm" className="royal-gradient border-0 text-primary-foreground">
            <Link href="/explore">Launch Live Demo</Link>
          </Button>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Open navigation menu"
                className="md:hidden"
              >
                <Menu aria-hidden="true" className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="font-display">opentrove</SheetTitle>
              </SheetHeader>
              <nav aria-label="Landing mobile" className="flex flex-col gap-1 px-4">
                {NAV_LINKS.map((link) =>
                  "external" in link && link.external ? (
                    <a
                      key={link.label}
                      href={link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      key={link.label}
                      href={link.href}
                      onClick={() => setOpen(false)}
                      className="rounded-md px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  ),
                )}
                <Button asChild className="royal-gradient mt-3 border-0 text-primary-foreground">
                  <Link href="/explore" onClick={() => setOpen(false)}>
                    Launch Live Demo
                  </Link>
                </Button>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
