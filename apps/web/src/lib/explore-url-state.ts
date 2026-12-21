"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
/**
 * Strict `nuqs` URL state for the storefront (`/explore`) and the account
 * profile (`/profile`), replacing the hand-rolled
 * `useSearchParams` + `router.push` patching.
 *
 * - Static filter keys ride `useQueryStates` (`shallow: true`,
 *   `clearOnDefault: true`, `throttleMs: 50`, replace history) so every
 *   filter writes a clean, shareable URL.
 * - Dynamic `attr_*` keys can't be declared statically, so they keep a
 *   narrow patch helper over `useSearchParams` with the same replace/scroll
 *   semantics and the same `attr_` codec as `lib/search-params.ts`.
 * - `lib/search-params.ts` stays the codec used by `proxy.ts` (the
 *   `/?q=…` 308 redirect) and the SDK query layer; the parsers here match
 *   it 1:1.
 */
import {
  parseAsBoolean,
  parseAsFloat,
  parseAsString,
  parseAsStringEnum,
  useQueryStates,
} from "nuqs";
import { useCallback, useMemo } from "react";

/** Sort options understood by the storefront feed (matches `urlWithPatch` users). */
export const EXPLORE_SORT_VALUES = [
  "featured",
  "newest",
  "price_asc",
  "price_desc",
  "popular",
] as const;

/**
 * Condition facet values — mirrors `ListingCondition` exactly (v1 encoded
 * `new`, which the API never accepted; the v2 codec fixes that).
 */
export const EXPLORE_CONDITION_VALUES = [
  "brand_new",
  "like_new",
  "good",
  "fair",
  "for_parts",
] as const;

/**
 * Parsers for the static `/explore` filter keys. Values intentionally stay
 * in their URL unit (dollars for prices) — the cents conversion happens in
 * `filtersFromSearchParams` at the API boundary.
 */
export const exploreFilterParsers = {
  q: parseAsString,
  category: parseAsString,
  location: parseAsString,
  condition: parseAsStringEnum([...EXPLORE_CONDITION_VALUES]),
  minPrice: parseAsFloat,
  maxPrice: parseAsFloat,
  verifiedOnly: parseAsBoolean,
  sort: parseAsStringEnum([...EXPLORE_SORT_VALUES]),
};

/** `nuqs` options shared by every storefront/profile hook. */
const URL_STATE_OPTIONS = {
  shallow: true,
  clearOnDefault: true,
  history: "replace",
  throttleMs: 50,
} as const;

export type ExploreFilterValues = {
  [K in keyof typeof exploreFilterParsers]: ReturnType<
    (typeof exploreFilterParsers)[K]["parseServerSide"]
  >;
};

const ATTR_PREFIX = "attr_";

/** Dynamic `attr_*` state: `{ "year_min": 2020 }` style codec mirror. */
export interface ExploreAttributes {
  eq: Record<string, string>;
  min: Record<string, number>;
  max: Record<string, number>;
}

/**
 * The storefront URL-state hook: parsed static filters + dynamic `attr_*`
 * patching, with everything replace-history + no-scroll.
 */
export function useExploreFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [filters, setFilters] = useQueryStates(exploreFilterParsers, URL_STATE_OPTIONS);

  const attributes = useMemo<ExploreAttributes>(() => {
    const eq: Record<string, string> = {};
    const min: Record<string, number> = {};
    const max: Record<string, number> = {};
    for (const [key, value] of searchParams.entries()) {
      if (!key.startsWith(ATTR_PREFIX) || !value) continue;
      const attrKey = key.slice(ATTR_PREFIX.length);
      if (attrKey.endsWith("_min")) {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) min[attrKey.slice(0, -4)] = parsed;
      } else if (attrKey.endsWith("_max")) {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) max[attrKey.slice(0, -4)] = parsed;
      } else {
        eq[attrKey] = value;
      }
    }
    return { eq, min, max };
  }, [searchParams]);

  /** Patch a dynamic `attr_*` key (`null` removes it). */
  const setAttr = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(searchParams.toString());
      const urlKey = key.startsWith(ATTR_PREFIX) ? key : `${ATTR_PREFIX}${key}`;
      if (value === null) next.delete(urlKey);
      else next.set(urlKey, value);
      next.delete("cursor");
      router.replace(next.size > 0 ? `${pathname}?${next.toString()}` : pathname, {
        scroll: false,
      });
    },
    [searchParams, router, pathname],
  );

  /** Reset the whole filter surface (static keys + every `attr_*`). */
  const reset = useCallback(() => {
    setFilters(null);
    const next = new URLSearchParams(searchParams.toString());
    let touched = false;
    for (const key of [...next.keys()]) {
      if (key.startsWith(ATTR_PREFIX)) {
        next.delete(key);
        touched = true;
      }
    }
    next.delete("cursor");
    router.replace(touched && next.size > 0 ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  }, [setFilters, searchParams, router, pathname]);

  return { filters, setFilters, attributes, setAttr, reset };
}

/** Profile surface tabs (`?tab=`). */
export const PROFILE_TAB_VALUES = ["listings", "saved", "messages"] as const;

export const profileParsers = {
  tab: parseAsStringEnum([...PROFILE_TAB_VALUES]).withDefault("listings"),
};

/** `?tab=listings|saved|messages` via nuqs (replace history, clearOnDefault). */
export function useProfileTab() {
  const [{ tab }, setState] = useQueryStates(profileParsers, URL_STATE_OPTIONS);
  const setTab = useCallback(
    (next: (typeof PROFILE_TAB_VALUES)[number]) => {
      void setState({ tab: next === "listings" ? null : next });
    },
    [setState],
  );
  return [tab, setTab] as const;
}
