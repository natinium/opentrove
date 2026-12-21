import type { Metadata } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { AppProviders } from "@/components/providers/app-providers";
import { OPENTROVE_THEME_SCRIPT, ThemeProvider } from "@/components/theme/theme-provider";

import "./globals.css";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const SITE_URL = "https://opentrove-web.vercel.app";
const DOCS_URL = "https://opentrove-docs.vercel.app/docs";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "opentrove — Open-source local commerce, refined.",
    template: "%s — opentrove",
  },
  description:
    "A modular, plugin-driven, open-source peer-to-peer classifieds platform with an independent docs portal, typed SDK, dual-role MCP server, and agent skills.",
  applicationName: "opentrove",
  keywords: [
    "classifieds",
    "marketplace",
    "peer-to-peer",
    "open source",
    "Next.js",
    "MCP",
    "Postgres",
    "Ethiopia",
  ],
  authors: [{ name: "opentrove contributors" }],
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "opentrove",
    title: "opentrove — Open-source local commerce, refined.",
    description:
      "A modular, plugin-driven, open-source peer-to-peer classifieds platform: hybrid Postgres search, a trust engine, an admin control plane, a dual-role MCP server, and typed SDKs.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "opentrove — Open-source local commerce, refined.",
    description:
      "A modular, plugin-driven, open-source peer-to-peer classifieds platform: hybrid Postgres search, a trust engine, an admin control plane, a dual-role MCP server, and typed SDKs.",
  },
  alternates: {
    canonical: SITE_URL,
    types: {
      "text/plain": `${DOCS_URL.replace("/docs", "")}/llms.txt`,
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        {/* A11y: skip navigation as the first focusable element of every route.
            Each route group provides its own <main id="main-content"> target. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        {/* Zero-flash Deep Nebula theme: applied before first paint. The script
            is a build-time constant (see theme-provider.tsx), never user input. */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static, build-time theme script with no dynamic content */}
        <script dangerouslySetInnerHTML={{ __html: OPENTROVE_THEME_SCRIPT }} />
        <ThemeProvider>
          {/* nuqs URL-state adapter (Phase 9A foundation): every parser-based
              search-param surface (explore feed now, admin tables in 9B)
              reads and writes the URL through this single provider. */}
          <NuqsAdapter>
            <AppProviders>{children}</AppProviders>
          </NuqsAdapter>
        </ThemeProvider>
      </body>
    </html>
  );
}
