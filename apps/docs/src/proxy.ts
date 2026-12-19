/**
 * Next.js 16 `proxy.ts` (the successor of `middleware.ts`).
 *
 * Markdown content negotiation for AI agents: any `/docs/*` request that
 * carries `Accept: text/markdown` (and does NOT accept `text/html`) is
 * transparently rewritten to `/md/docs/...`, which serves the raw Markdown
 * of the page via the llms store. Browser requests are untouched.
 */
import { type NextRequest, NextResponse } from "next/server";

export default function proxy(request: NextRequest): NextResponse {
  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("text/markdown") && !accept.includes("text/html")) {
    const url = request.nextUrl.clone();
    url.pathname = `/md${url.pathname}`;
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/docs/:path*"],
};
