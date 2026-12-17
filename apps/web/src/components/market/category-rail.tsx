"use client";

import type { CategoryItem } from "@opentrove/client";
/**
 * Horizontal category rail: "All" plus the live active categories with
 * Lucide icons and a live count badge per category.
 */
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryIcon } from "@/lib/category-icons";
import { cn } from "@/lib/utils";

export function CategoryRail({
  categories,
  activeSlug,
}: Readonly<{ categories: CategoryItem[] | undefined; activeSlug: string | null }>) {
  return (
    <nav aria-label="Categories" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <div className="flex items-center gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <CategoryChip label="All" href="/" active={!activeSlug} />
        {(categories ?? []).map((category) => {
          const Icon = categoryIcon(category.icon);
          return (
            <CategoryChip
              key={category.id}
              label={category.name}
              href={`/?category=${category.slug}`}
              active={activeSlug === category.slug}
              icon={<Icon aria-hidden="true" className="size-3.5" />}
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
}: Readonly<{ label: string; href: string; active: boolean; icon?: React.ReactNode }>) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
        active
          ? "border-primary/50 bg-primary/10 text-primary"
          : "border-border/70 bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
    >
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
