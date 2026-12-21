"use client";

/**
 * URL <-> search filter codec: one source of truth for the storefront's
 * synced query string (`?q=&category=&location=&condition=&minPrice=&
 * maxPrice=&verifiedOnly=&sort=&attr_*=`) and the SDK's search params.
 *
 * Since Phase 9A the marketplace feed lives at **`/explore`** (the `/`
 * route serves the product landing page), so every generated storefront
 * URL defaults to the `/explore` base path.
 */
import type { CategoryItem, SearchListingsParams } from "@opentrove/client";
import type { AttributeFilter } from "@opentrove/core";

const ATTR_PREFIX = "attr_";

/** Canonical storefront base path (marketplace feed route). */
export const EXPLORE_BASE_PATH = "/explore";

export function filtersFromSearchParams(searchParams: URLSearchParams): SearchListingsParams {
  const attributes: Record<string, AttributeFilter> = {};
  for (const [key, value] of searchParams.entries()) {
    if (!key.startsWith(ATTR_PREFIX) || !value) continue;
    const attrKey = key.slice(ATTR_PREFIX.length);
    if (attrKey.endsWith("_min")) {
      const target = attrKey.slice(0, -4);
      attributes[target] = { ...attributes[target], gte: Number(value) };
    } else if (attrKey.endsWith("_max")) {
      const target = attrKey.slice(0, -4);
      attributes[target] = { ...attributes[target], lte: Number(value) };
    } else {
      attributes[attrKey] = { eq: value };
    }
  }

  const numeric = (name: string): number | undefined => {
    const raw = searchParams.get(name);
    if (raw === null || raw === "") return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : undefined;
  };

  const sort = searchParams.get("sort");
  return {
    q: searchParams.get("q") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    location: searchParams.get("location") ?? undefined,
    condition: (searchParams.get("condition") ?? undefined) as SearchListingsParams["condition"],
    minPrice: numeric("minPrice"),
    maxPrice: numeric("maxPrice"),
    verifiedOnly: searchParams.get("verifiedOnly") === "true" ? true : undefined,
    attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
    sort: (sort ?? undefined) as SearchListingsParams["sort"],
    limit: 12,
  };
}

/** True when any filter beyond the defaults is active. */
export function hasActiveFilters(searchParams: URLSearchParams): boolean {
  const keys = [
    "q",
    "category",
    "location",
    "condition",
    "minPrice",
    "maxPrice",
    "verifiedOnly",
    "sort",
  ];
  if (keys.some((key) => searchParams.get(key))) return true;
  for (const key of searchParams.keys()) {
    if (key.startsWith(ATTR_PREFIX)) return true;
  }
  return false;
}

/**
 * Builds the storefront URL with a filter patch applied: `null` values
 * remove their keys, `undefined` values are left untouched. Defaults to
 * the `/explore` feed route.
 */
export function urlWithPatch(
  searchParams: URLSearchParams,
  patch: Record<string, string | null>,
  basePath: string = EXPLORE_BASE_PATH,
): string {
  const next = new URLSearchParams(searchParams.toString());
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) next.delete(key);
    else next.set(key, value);
  }
  next.delete("cursor");
  return next.size > 0 ? `${basePath}?${next.toString()}` : basePath;
}

/** Filterable attribute definitions for a category (dynamic facets). */
export function filterableAttributes(category: CategoryItem | undefined) {
  return (category?.attributeSchema ?? []).filter((def) => def.filterable);
}
