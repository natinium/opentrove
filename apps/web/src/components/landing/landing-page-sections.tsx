/**
 * The landing page's composed sections — kept as a synchronous server
 * component so it can render in any React environment (including Vitest).
 * `(landing)/page.tsx` is the thin async wrapper that opts the route into
 * request-time rendering before delegating here.
 */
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

export function LandingSections() {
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
