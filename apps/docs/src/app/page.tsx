import { BookOpen, Bot, Boxes, ShieldCheck, Sparkles, TerminalSquare } from "lucide-react";
import Link from "next/link";

import { OPENAPI_PAGE_COUNT } from "@/lib/shared";

const WEB_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://opentrove-web.vercel.app";

const CARDS = [
  {
    href: "/docs/getting-started/quick-start",
    icon: Sparkles,
    title: "5-Minute $0 Deploy",
    body: "Vercel Hobby + Neon Free Postgres + Vercel Blob. Clone, paste three keys, ship your own marketplace.",
  },
  {
    href: "/docs/architecture/plugins",
    icon: Boxes,
    title: "Plugin Engine",
    body: "Declarative config, lifecycle hooks, custom Zod endpoints, and plugin-contributed MCP tools.",
  },
  {
    href: "/docs/integrations/mcp-server",
    icon: Bot,
    title: "Dual-Role MCP",
    body: "23 built-in tools over Streamable HTTP or stdio — role-scoped for buyers/sellers and admins.",
  },
  {
    href: "/docs/api-reference",
    icon: TerminalSquare,
    title: "API Reference",
    body: `Interactive OpenAPI 3.1 reference — ${OPENAPI_PAGE_COUNT} operations with schemas and a try-it-out playground.`,
  },
] as const;

export default function DocsHomePage() {
  return (
    <main className="flex min-h-screen flex-col">
      <section className="nebula-gradient nebula-stars">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-6 px-6 py-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">
            <ShieldCheck aria-hidden="true" className="size-3.5" />
            Open source under MIT · Phase 6 complete
          </span>
          <h1 className="font-display max-w-3xl text-4xl leading-tight font-bold tracking-tight text-white md:text-6xl">
            The Better Auth for{" "}
            <span className="bg-gradient-to-r from-[#C7D2FE] via-[#8B93F8] to-[#7548D2] bg-clip-text text-transparent">
              Peer-to-Peer Classifieds
            </span>
          </h1>
          <p className="max-w-2xl text-base text-white/70 md:text-lg">
            opentrove is the open-source local-commerce platform for Ethiopia and beyond —
            trust-engine moderation, hybrid search, multi-currency listings, a full ops control
            plane, and AI-native surfaces. This portal documents every layer for users, admins, and
            plugin developers.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/docs"
              className="royal-gradient inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              <BookOpen aria-hidden="true" className="size-4" />
              Read the docs
            </Link>
            <a
              href={`${WEB_URL}/explore`}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Open the live storefront
            </a>
            <a
              href={WEB_URL}
              className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white/70 transition-colors hover:text-white"
            >
              What is OpenTrove?
            </a>
            <a
              href="https://github.com/natinium/opentrove"
              className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white/70 transition-colors hover:text-white"
            >
              GitHub repository
            </a>
          </div>
        </div>
      </section>
      <section className="mx-auto grid w-full max-w-5xl gap-4 px-6 py-16 md:grid-cols-2">
        {CARDS.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group flex flex-col gap-2 rounded-xl border border-fd-border bg-fd-card p-6 transition-colors hover:border-fd-ring"
          >
            <card.icon aria-hidden="true" className="size-5 text-fd-primary" />
            <h2 className="font-display text-lg font-semibold">{card.title}</h2>
            <p className="text-sm text-fd-muted-foreground">{card.body}</p>
          </Link>
        ))}
      </section>
      <section className="mx-auto w-full max-w-5xl px-6 pb-20">
        <div className="rounded-xl border border-fd-border bg-fd-card p-6 text-sm text-fd-muted-foreground">
          AI coding assistant? This portal is LLM-native: point your agent at{" "}
          <code className="rounded bg-fd-muted px-1.5 py-0.5 text-fd-foreground">/llms.txt</code>{" "}
          and{" "}
          <code className="rounded bg-fd-muted px-1.5 py-0.5 text-fd-foreground">
            /llms-full.txt
          </code>
          , or negotiate raw Markdown with{" "}
          <code className="rounded bg-fd-muted px-1.5 py-0.5 text-fd-foreground">
            Accept: text/markdown
          </code>{" "}
          on any docs page.
        </div>
      </section>
    </main>
  );
}
