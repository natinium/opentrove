"use client";

import type { CategoryItem } from "@opentrove/client";
import { BadgeCheck, LayoutGrid, List, SlidersHorizontal, X } from "lucide-react";
/**
 * URL-synced filter toolbar: condition, price band, verified-sellers-only,
 * dynamic category attribute facets, sort, grid/list density, and a
 * "Clear filters" reset. All changes write strict nuqs URL state
 * (`lib/explore-url-state.ts`) — replace history, clearOnDefault.
 */
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { filterableAttributes } from "@/lib/search-params";

const SORTS = [
  { value: "featured", label: "Featured First" },
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "popular", label: "Most Viewed" },
];

const CONDITIONS = [
  { value: "brand_new", label: "Brand New" },
  { value: "like_new", label: "Like New" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "for_parts", label: "For Parts" },
];

/** The nuqs-driven URL state produced by `useExploreFilters`. */
interface FilterToolbarState {
  filters: {
    q: string | null;
    category: string | null;
    location: string | null;
    condition: "brand_new" | "like_new" | "good" | "fair" | "for_parts" | null;
    minPrice: number | null;
    maxPrice: number | null;
    verifiedOnly: boolean | null;
    sort: (typeof SORTS)[number]["value"] | null;
  };
  attributes: {
    eq: Record<string, string>;
    min: Record<string, number>;
    max: Record<string, number>;
  };
  setFilters: (patch: Record<string, string | number | boolean | null>) => void;
  setAttr: (key: string, value: string | null) => void;
  onReset: () => void;
}

export function FilterToolbar({
  filters,
  attributes,
  setFilters,
  setAttr,
  onReset,
  categories,
  view,
  onViewChange,
}: Readonly<{
  filters: FilterToolbarState["filters"];
  attributes: FilterToolbarState["attributes"];
  setFilters: FilterToolbarState["setFilters"];
  setAttr: FilterToolbarState["setAttr"];
  onReset: () => void;
  categories: CategoryItem[];
  view: "grid" | "list";
  onViewChange: (view: "grid" | "list") => void;
}>) {
  const activeCategorySlug = filters.category ?? undefined;
  const activeCategory = categories.find((category) => category.slug === activeCategorySlug);
  const facets = filterableAttributes(activeCategory);
  const hasFilters =
    filters.q !== null ||
    filters.category !== null ||
    filters.location !== null ||
    filters.condition !== null ||
    filters.minPrice !== null ||
    filters.maxPrice !== null ||
    filters.verifiedOnly === true ||
    (filters.sort !== null && filters.sort !== "featured") ||
    Object.keys(attributes.eq).length > 0 ||
    Object.keys(attributes.min).length > 0 ||
    Object.keys(attributes.max).length > 0;

  return (
    <section aria-label="Filters" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card/60 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal aria-hidden="true" className="size-4 text-muted-foreground" />

          <Select
            value={filters.condition ?? "any"}
            onValueChange={(value) => setFilters({ condition: value === "any" ? null : value })}
          >
            <SelectTrigger size="sm" className="w-32" aria-label="Condition filter">
              <SelectValue placeholder="Condition" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any Condition</SelectItem>
              {CONDITIONS.map((condition) => (
                <SelectItem key={condition.value} value={condition.value}>
                  {condition.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const min = String(data.get("min") ?? "");
              const max = String(data.get("max") ?? "");
              setFilters({
                minPrice: min ? Number(min) : null,
                maxPrice: max ? Number(max) : null,
              });
            }}
          >
            <Input
              name="min"
              type="number"
              min={0}
              placeholder="Min $"
              defaultValue={filters.minPrice !== null ? String(filters.minPrice) : ""}
              aria-label="Minimum price in dollars"
              className="h-8 w-20 text-xs"
            />
            <span className="text-xs text-muted-foreground">–</span>
            <Input
              name="max"
              type="number"
              min={0}
              placeholder="Max $"
              defaultValue={filters.maxPrice !== null ? String(filters.maxPrice) : ""}
              aria-label="Maximum price in dollars"
              className="h-8 w-20 text-xs"
            />
            <Button type="submit" variant="secondary" size="sm" className="h-8">
              Go
            </Button>
          </form>

          <span className="flex cursor-pointer items-center gap-2 rounded-full border border-border/70 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40">
            <Switch
              size="sm"
              checked={filters.verifiedOnly === true}
              onCheckedChange={(checked) => setFilters({ verifiedOnly: checked ? true : null })}
            />
            <BadgeCheck aria-hidden="true" className="size-3.5 text-emerald-500" />
            Verified Sellers Only
          </span>

          <div className="ml-auto flex items-center gap-2">
            <Select
              value={filters.sort ?? "featured"}
              onValueChange={(value) => setFilters({ sort: value === "featured" ? null : value })}
            >
              <SelectTrigger size="sm" className="w-44" aria-label="Sort order">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORTS.map((sort) => (
                  <SelectItem key={sort.value} value={sort.value}>
                    {sort.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center rounded-md border border-border/70 p-0.5">
              <Button
                variant={view === "grid" ? "secondary" : "ghost"}
                size="icon"
                aria-label="Grid view"
                aria-pressed={view === "grid"}
                className="size-7"
                onClick={() => onViewChange("grid")}
              >
                <LayoutGrid aria-hidden="true" className="size-3.5" />
              </Button>
              <Button
                variant={view === "list" ? "secondary" : "ghost"}
                size="icon"
                aria-label="List view"
                aria-pressed={view === "list"}
                className="size-7"
                onClick={() => onViewChange("list")}
              >
                <List aria-hidden="true" className="size-3.5" />
              </Button>
            </div>

            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={onReset}
                aria-label="Clear all filters"
              >
                <X aria-hidden="true" className="size-3.5" />
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        {/* Dynamic category attribute facets */}
        {facets.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
            <span className="text-xs font-medium text-muted-foreground">
              {activeCategory?.name} facets
            </span>
            {facets.map((facet) => {
              if (facet.type === "select" && facet.options?.length) {
                return (
                  <Select
                    key={facet.key}
                    value={attributes.eq[facet.key] ?? "any"}
                    onValueChange={(value) => setAttr(facet.key, value === "any" ? null : value)}
                  >
                    <SelectTrigger size="sm" className="h-8 w-40 text-xs" aria-label={facet.label}>
                      <SelectValue placeholder={facet.label} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">{facet.label}: Any</SelectItem>
                      {facet.options.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                );
              }
              if (facet.type === "number") {
                return (
                  <form
                    key={facet.key}
                    className="flex items-center gap-1"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const data = new FormData(event.currentTarget);
                      const min = String(data.get("min") ?? "");
                      const max = String(data.get("max") ?? "");
                      setAttr(`${facet.key}_min`, min || null);
                      setAttr(`${facet.key}_max`, max || null);
                    }}
                  >
                    <Label htmlFor={`facet-${facet.key}`} className="sr-only">
                      {facet.label}
                    </Label>
                    <Input
                      id={`facet-${facet.key}`}
                      name="min"
                      type="number"
                      placeholder={`${facet.label} min`}
                      aria-label={`${facet.label} minimum`}
                      defaultValue={
                        attributes.min[facet.key] !== undefined
                          ? String(attributes.min[facet.key])
                          : ""
                      }
                      className="h-8 w-28 text-xs"
                    />
                    <span className="text-xs text-muted-foreground">–</span>
                    <Input
                      name="max"
                      type="number"
                      placeholder="max"
                      aria-label={`${facet.label} maximum`}
                      defaultValue={
                        attributes.max[facet.key] !== undefined
                          ? String(attributes.max[facet.key])
                          : ""
                      }
                      className="h-8 w-20 text-xs"
                    />
                    <Button type="submit" variant="secondary" size="sm" className="h-8">
                      Set
                    </Button>
                  </form>
                );
              }
              if (facet.type === "boolean") {
                return (
                  <span
                    key={facet.key}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-border/70 px-3 py-1.5 text-xs text-muted-foreground"
                  >
                    <Switch
                      size="sm"
                      checked={attributes.eq[facet.key] === "true"}
                      onCheckedChange={(checked) => setAttr(facet.key, checked ? "true" : null)}
                    />
                    {facet.label}
                  </span>
                );
              }
              return (
                <form
                  key={facet.key}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const value = String(data.get("value") ?? "");
                    setAttr(facet.key, value || null);
                  }}
                >
                  <Input
                    name="value"
                    placeholder={facet.label}
                    aria-label={facet.label}
                    defaultValue={attributes.eq[facet.key] ?? ""}
                    className="h-8 w-36 text-xs"
                  />
                </form>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}
