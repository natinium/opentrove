import type { Metadata } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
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

export const metadata: Metadata = {
  title: {
    default: "opentrove — Open-source local commerce, refined.",
    template: "%s — opentrove",
  },
  description:
    "A modular, plugin-driven, open-source peer-to-peer classifieds platform with an independent docs portal, typed SDK, dual-role MCP server, and agent skills.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        {/* Zero-flash Deep Nebula theme: applied before first paint. The script
            is a build-time constant (see theme-provider.tsx), never user input. */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static, build-time theme script with no dynamic content */}
        <script dangerouslySetInnerHTML={{ __html: OPENTROVE_THEME_SCRIPT }} />
        <ThemeProvider>
          <AppProviders>{children}</AppProviders>
        </ThemeProvider>
      </body>
    </html>
  );
}
