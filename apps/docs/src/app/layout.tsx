import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";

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

const SITE_URL = "https://opentrove-docs.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "opentrove docs — Open-source local commerce, refined.",
    template: "%s — opentrove",
  },
  description:
    "Documentation for opentrove: a modular, plugin-driven, open-source peer-to-peer classifieds platform with a typed SDK, dual-role MCP server, and agent skills.",
  applicationName: "opentrove docs",
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "opentrove docs",
    title: "opentrove docs — guides, API reference, MCP, and skills",
    description:
      "Quick-start, architecture deep-dives, an interactive OpenAPI reference for all 38 REST endpoints, MCP integration guides, and agent skills for opentrove.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "opentrove docs — guides, API reference, MCP, and skills",
    description:
      "Quick-start, architecture deep-dives, an interactive OpenAPI reference for all 38 REST endpoints, MCP integration guides, and agent skills for opentrove.",
  },
  alternates: {
    canonical: SITE_URL,
    types: { "text/plain": `${SITE_URL}/llms.txt` },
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
      className={`${geist.variable} ${geistMono.variable} ${spaceGrotesk.variable}`}
    >
      <body className="flex min-h-screen flex-col font-sans">
        <RootProvider>{children}</RootProvider>
      </body>
    </html>
  );
}
