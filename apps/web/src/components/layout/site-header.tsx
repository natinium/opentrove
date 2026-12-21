"use client";

import type { SupportedCurrency } from "@opentrove/client";
import { Check, Globe, Plus, Search, Settings } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
/**
 * Sticky consumer header (h-16): logo, location selector, ⌘K search,
 * theme toggle, currency quick-pill, docs link, settings, sign-in / avatar
 * dropdown, and the Post Ad Nebula CTA.
 *
 * URL-synced leaf components (search input, location select) read
 * `useSearchParams()` and sit behind their own Suspense boundaries for
 * Next.js `cacheComponents`.
 */
import { Suspense, useEffect, useRef } from "react";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { UserAvatarMenu } from "@/components/layout/user-avatar-menu";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocations } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { useSession } from "@/hooks/use-session";
import { CURRENCIES, DOCS_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

function LocationSelect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: locations } = useLocations();
  const active = searchParams.get("location");

  const navigate = (slug: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (slug) params.set("location", slug);
    else params.delete("location");
    router.push(params.size > 0 ? `/explore?${params.toString()}` : "/explore");
  };

  const label = active
    ? (locations?.find((location) => location.slug === active)?.name ?? active)
    : "All Locations";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="hidden gap-1.5 text-muted-foreground md:inline-flex"
        >
          <Globe aria-hidden="true" className="size-4" />
          <span className="max-w-32 truncate">{label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onClick={() => navigate(null)} className="text-sm">
          {active ? null : <Check aria-hidden="true" className="size-4" />}
          <span className={cn(active && "pl-4")}>All Locations</span>
        </DropdownMenuItem>
        {(locations ?? []).map((location) => (
          <DropdownMenuItem
            key={location.id}
            onClick={() => navigate(location.slug)}
            className="text-sm"
          >
            {active === location.slug ? <Check aria-hidden="true" className="size-4" /> : null}
            <span className={cn(active !== location.slug && "pl-4")}>{location.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HeaderSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const activeQuery = searchParams.get("q") ?? "";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <form
      className="relative hidden w-full max-w-md flex-1 md:block"
      onSubmit={(event) => {
        event.preventDefault();
        const value = inputRef.current?.value.trim() ?? "";
        const params = new URLSearchParams(searchParams.toString());
        if (value) params.set("q", value);
        else params.delete("q");
        router.push(params.size > 0 ? `/explore?${params.toString()}` : "/explore");
      }}
    >
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        type="search"
        role="searchbox"
        aria-label="Search listings"
        placeholder="Search MacBook, Porsche, Addis Ababa…"
        defaultValue={activeQuery}
        className="w-full bg-muted/60 pl-9 pr-14"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-border bg-background px-1.5 font-mono text-[10px] text-muted-foreground lg:block">
        ⌘K
      </kbd>
    </form>
  );
}

function CurrencyPill() {
  const { currency, setCurrency } = usePreferences();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label="Change display currency"
          className="h-8 rounded-full px-3 font-mono text-xs"
        >
          {currency}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {CURRENCIES.map((code: SupportedCurrency) => (
          <DropdownMenuItem key={code} onClick={() => setCurrency(code)} className="text-sm">
            {currency === code ? <Check aria-hidden="true" className="size-4" /> : null}
            <span className={cn(currency !== code && "pl-4", "font-mono text-xs")}>{code}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SiteHeader() {
  const { user } = useSession();

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="opentrove home" className="shrink-0">
          <OpenTroveLogo withWordmark />
        </Link>

        <Suspense fallback={null}>
          <LocationSelect />
        </Suspense>

        <Suspense
          fallback={<Skeleton className="hidden h-9 w-full max-w-md flex-1 rounded-md md:block" />}
        >
          <HeaderSearch />
        </Suspense>

        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <CurrencyPill />
          {user ? (
            <Button variant="ghost" size="icon" asChild aria-label="App settings">
              <Link href="/settings">
                <Settings aria-hidden="true" className="size-4" />
              </Link>
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="hidden text-muted-foreground sm:inline-flex"
          >
            <Link href="/explore">Explore</Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="hidden text-muted-foreground sm:inline-flex"
          >
            <a href={DOCS_URL} target="_blank" rel="noreferrer">
              Docs
            </a>
          </Button>
          {user ? (
            <UserAvatarMenu
              user={{
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role ?? "user",
                avatarBg: user.avatarBg ?? "bg-[#4F46E5]",
                handle: user.handle ?? user.email.split("@")[0] ?? user.id,
              }}
            />
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link href="/auth/sign-in">Sign In</Link>
            </Button>
          )}
          <Button size="sm" asChild className="royal-gradient border-0 text-primary-foreground">
            <Link href="/post">
              <Plus aria-hidden="true" className="size-4" />
              Post Ad
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
