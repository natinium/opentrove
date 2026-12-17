/**
 * Next.js 16 `proxy.ts` (the successor of `middleware.ts`).
 *
 * Optimistic gate for authenticated page areas: if no session cookie is
 * present we redirect to the sign-in page with a `next` hint. The cookie
 * check is intentionally cheap — the real authorization happens server-side
 * in layouts, route handlers, and `resolveApiActor()`; a forged cookie only
 * buys a round trip to the server before being rejected there.
 *
 * API routes (`/api/*`) are deliberately NOT matched here: they return
 * proper JSON 401s themselves.
 */
import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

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
  const { pathname } = request.nextUrl;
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
    "/profile/:path*",
    "/settings/:path*",
    "/post/:path*",
    "/dashboard/:path*",
    "/admin/:path*",
    "/listings/:path*/edit",
  ],
};
