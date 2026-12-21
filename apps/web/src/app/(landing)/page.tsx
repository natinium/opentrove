/**
 * Product landing page (`/`): the OSS positioning surface. The hero preview
 * renders the real `ListingCardView` whose relative timestamps read the
 * clock (`Date.now()` inside `timeAgo`) — illegal during a static
 * prerender under `cacheComponents`, and Next 16.5.1 double-inserts
 * streamed Suspense holes on fully-static routes (a second detached copy
 * appears after hydration). The account/admin segments already solve this
 * by opting into request-time rendering with `connection()`; the landing
 * does the same. It reads no database, so per-request SSR stays fast.
 *
 * History: through Phase 8 this route rendered the marketplace feed; v2
 * (Phase 9A) moved the feed to `/explore` and made `/` the landing page.
 * Legacy feed URLs (`/?q=…`) 308-redirect in `src/proxy.ts`.
 */
import type { Metadata } from "next";
import { connection } from "next/server";
import { LandingSections } from "@/components/landing/landing-page-sections";

const SITE_URL = "https://opentrove-web.vercel.app";

export const metadata: Metadata = {
  title: {
    // absolute: bypasses the "%s — opentrove" template (which would duplicate the brand)
    absolute:
      "opentrove — The open-source classifieds platform that treats trust as infrastructure",
  },
  description:
    "Self-hosted marketplace software with Postgres-native search, a risk-scoring trust engine, dynamic category schemas, and an MCP-enabled operations plane. MIT licensed, deployable in minutes.",
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "opentrove",
    title: "opentrove — trust as infrastructure for open marketplaces",
    description:
      "Postgres-native search (0.30 ms FTS P50), a 94% accurate trust engine, dynamic category schemas, 25 MCP tools. Self-hosted in five minutes, $0.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "opentrove — trust as infrastructure for open marketplaces",
    description:
      "Postgres-native search (0.30 ms FTS P50), a 94% accurate trust engine, dynamic category schemas, 25 MCP tools. Self-hosted in five minutes, $0.",
  },
  robots: { index: true, follow: true },
};

export default async function LandingPage() {
  await connection();
  return <LandingSections />;
}
