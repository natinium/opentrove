/**
 * Product landing page (`/`): the OSS positioning surface. Server-rendered
 * with tiny client islands (mobile nav sheet, theme toggle, code tabs,
 * copy buttons, hero preview category filters). Zero API calls — all demo
 * data is the deterministic seed mirror in `lib/launch-preview-data.ts`.
 *
 * History: through Phase 8 this route rendered the marketplace feed; v2
 * (Phase 9A) moved the feed to `/explore` and made `/` the landing page.
 * Legacy feed URLs (`/?q=…`) 308-redirect in `src/proxy.ts`.
 */
import type { Metadata } from "next";
import { BenchmarksSection } from "@/components/landing/benchmarks-section";
import { BentoGrid } from "@/components/landing/bento-grid";
import { CodeShowcase } from "@/components/landing/code-showcase";
import { ComparisonTable } from "@/components/landing/comparison-table";
import { DeployCta } from "@/components/landing/deploy-cta";
import { HeroSection } from "@/components/landing/hero-section";
import { ProofStrip } from "@/components/landing/proof-strip";
import { SecuritySection } from "@/components/landing/security-section";
import { REPO_URL } from "@/lib/site";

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

/** JSON-LD: SoftwareApplication + Organization (valid schema.org vocabulary). */
function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: "opentrove",
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Marketplace platform",
        operatingSystem: "Node.js 20+, PostgreSQL 18",
        url: SITE_URL,
        codeRepository: REPO_URL,
        license: "https://opensource.org/licenses/MIT",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        description:
          "Open-source peer-to-peer classifieds platform: Postgres-native hybrid search, risk-scoring trust engine, dynamic category schemas, plugin engine, dual-role MCP server, and a full admin operations plane.",
      },
      {
        "@type": "Organization",
        name: "opentrove contributors",
        url: SITE_URL,
        sameAs: [REPO_URL],
      },
    ],
  };
  return (
    // biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON-LD built from repo constants, no user input
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />
  );
}

export default function LandingPage() {
  return (
    <>
      <JsonLd />
      <HeroSection />
      <ProofStrip />
      <BentoGrid />
      <CodeShowcase />
      <BenchmarksSection />
      <SecuritySection />
      <ComparisonTable />
      <DeployCta />
    </>
  );
}
