"use client";

import type { CategoryItem } from "@opentrove/client";
/**
 * Horizontal category rail: "All" plus the live active categories with
 * Lucide icons and a live count badge per category.
 *
 * Two modes:
 * - **Link mode** (default): chips navigate to `/explore?category=…` —
 *   used by the storefront feed.
 * - **Interactive mode** (`onCategorySelect`): chips act as filter tabs
 *   and call the handler instead of navigating — used by the landing
 *   page `HeroPreview`, which filters its static seeded dataset locally
 *   with zero navigation and zero network.
 */
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryIcon } from "@/lib/category-icons";
import { cn } from "@/lib/utils";

export function CategoryRail({
  categories,
  activeSlug,
  onCategorySelect,
}: Readonly<{
  categories: CategoryItem[] | undefined;
  activeSlug: string | null;
  /** When provided, chips filter locally instead of navigating. */
  onCategorySelect?: (slug: string | null) => void;
}>) {
  const interactive = typeof onCategorySelect === "function";
  return (
    <nav
      aria-label="Categories"
      className={cn(
        "flex w-full justify-center sm:justify-start",
        !interactive && "mx-auto max-w-6xl px-4 sm:px-6",
      )}
    >
      <div className="flex items-center gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <CategoryChip
          label="All"
          href="/explore"
          active={!activeSlug}
          onSelect={interactive ? () => onCategorySelect(null) : undefined}
        />
        {(categories ?? []).map((category) => {
          const Icon = categoryIcon(category.icon);
          return (
            <CategoryChip
              key={category.id}
              label={category.name}
              href={`/explore?category=${category.slug}`}
              active={activeSlug === category.slug}
              icon={<Icon aria-hidden="true" className="size-3.5" />}
              onSelect={interactive ? () => onCategorySelect(category.slug) : undefined}
            />
          );
        })}
        {!categories ? <CategoryChipSkeleton /> : null}
      </div>
    </nav>
  );
}

function CategoryChip({
  label,
  href,
  active,
  icon,
  onSelect,
}: Readonly<{
  label: string;
  href: string;
  active: boolean;
  icon?: React.ReactNode;
  onSelect?: () => void;
}>) {
  const className = cn(
    "flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
    active
      ? "border-primary/50 bg-primary/10 text-primary"
      : "border-border/70 bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
  );

  if (onSelect) {
    return (
      <button type="button" onClick={onSelect} aria-pressed={active} className={className}>
        {icon}
        {label}
      </button>
    );
  }

  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={className}>
      {icon}
      {label}
    </Link>
  );
}

function CategoryChipSkeleton() {
  return (
    <div className="flex shrink-0 gap-2">
      {[0, 1, 2].map((key) => (
        <Skeleton key={key} className="h-8 w-24 rounded-full" />
      ))}
    </div>
  );
}
