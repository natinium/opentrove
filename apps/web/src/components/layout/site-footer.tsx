"use client";

/**
 * Storefront footer: logo, primary destinations, docs, and the repository.
 */
import Link from "next/link";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { DOCS_URL, REPO_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-muted/30">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <OpenTroveLogo withWordmark className="size-7" />
          <p className="text-xs text-muted-foreground">
            Open-source local commerce, refined — MIT licensed.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground"
        >
          <Link href="/explore" className="transition-colors hover:text-foreground">
            Marketplace
          </Link>
          <Link href="/post" className="transition-colors hover:text-foreground">
            Post Ad
          </Link>
          <Link href="/brand" className="transition-colors hover:text-foreground">
            Brand Kit
          </Link>
          <a
            href={DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-foreground"
          >
            Documentation
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-foreground"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
