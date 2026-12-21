/**
 * Next.js 16 `proxy.ts` (the successor of `middleware.ts`).
 *
 * Two responsibilities:
 *
 * 1. Legacy storefront URL redirect (Phase 9A): the marketplace feed moved
 *    from `/` to `/explore`, so any old feed URL — `/?q=…`, `/?category=…`,
 *    `/?attr_year=…` — is permanently redirected (308) with its query
 *    string intact. Bare `/` (and marketing params like `?utm_source=…`)
 *    renders the product landing page untouched.
 *
 * 2. Optimistic gate for authenticated page areas: if no session cookie is
 *    present we redirect to the sign-in page with a `next` hint. The cookie
 *    check is intentionally cheap — the real authorization happens
 *    server-side in layouts, route handlers, and `resolveApiActor()`; a
 *    forged cookie only buys a round trip to the server before being
 *    rejected there.
 *
 * API routes (`/api/*`) are deliberately NOT matched here: they return
 * proper JSON 401s themselves.
 */
import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/** Query keys that mark a URL as a legacy v1 storefront feed URL. */
const LEGACY_FEED_KEYS = [
  "q",
  "category",
  "location",
  "condition",
  "minPrice",
  "maxPrice",
  "verifiedOnly",
  "sort",
  "cursor",
] as const;

const LEGACY_ATTR_PREFIX = "attr_";

function isLegacyFeedUrl(pathname: string, searchParams: URLSearchParams): boolean {
  if (pathname !== "/") return false;
  for (const key of LEGACY_FEED_KEYS) {
    if (searchParams.has(key)) return true;
  }
  for (const key of searchParams.keys()) {
    if (key.startsWith(LEGACY_ATTR_PREFIX)) return true;
  }
  return false;
}

/** Page prefixes that require at least an optimistic session cookie. */
const PROTECTED_PREFIXES = ["/profile", "/settings", "/post", "/dashboard", "/admin"];

/** Shape of the protected listing-edit route (`/listings/<id>/edit`). */
const LISTING_EDIT_RE = /^\/listings\/[^/]+\/edit$/;

function isProtected(pathname: string): boolean {
  if (LISTING_EDIT_RE.test(pathname)) return true;
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export default function proxy(request: NextRequest): NextResponse {
  const { pathname, searchParams } = request.nextUrl;

  // Legacy `/?q=…` storefront URLs → 308 (permanent, query preserved).
  if (isLegacyFeedUrl(pathname, searchParams)) {
    const url = request.nextUrl.clone();
    url.pathname = "/explore";
    return NextResponse.redirect(url, 308);
  }

  if (isProtected(pathname) && !getSessionCookie(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/sign-in";
    url.search = "";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/profile/:path*",
    "/settings/:path*",
    "/post/:path*",
    "/dashboard/:path*",
    "/admin/:path*",
    "/listings/:path*/edit",
  ],
};
