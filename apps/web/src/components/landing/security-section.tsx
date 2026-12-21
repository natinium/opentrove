/**
 * Security section ("Better Auth for Classifieds") + the `opentrove-ops`
 * admin-plane teaser. Facts only — each row cites a real mechanism in the
 * repo (auth.ts, resolveApiActor, webhooks HMAC, rate_limit_buckets).
 */
import { ArrowRight, Ban, Gauge, KeyRound, Lock, ShieldCheck, Webhook } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DOCS_URL } from "@/lib/site";

const SECURITY_ROWS = [
  {
    icon: Lock,
    title: "Sessions, Bearer, and API keys in one gate",
    body: "Better Auth cookie sessions for browsers, JWT Bearer for SDKs, x-api-key for agents — all resolve through one typed actor model.",
  },
  {
    icon: KeyRound,
    title: "Scoped API keys with server-enforced RBAC",
    body: "Admin-only fields are typed input: false at the plugin boundary; a user key simply cannot express an admin mutation.",
  },
  {
    icon: ShieldCheck,
    title: "Scrypt password hashing + verified sessions",
    body: "Better Auth defaults end to end; sessions carry impersonation metadata for support workflows.",
  },
  {
    icon: Gauge,
    title: "Postgres-native rate limiting",
    body: "Per-key and per-IP token buckets in rate_limit_buckets — no Redis dependency, survives serverless cold starts.",
  },
  {
    icon: Webhook,
    title: "HMAC-SHA256 signed webhooks",
    body: "Every delivery is signed and timestamped; retries and the delivery log land in Phase 9C.",
  },
] as const;

export function SecuritySection() {
  return (
    <section aria-labelledby="security-heading" className="border-y border-border/60 bg-muted/30">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-6 md:py-20 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <div>
            <h2
              id="security-heading"
              className="font-display text-3xl font-bold tracking-tight sm:text-4xl"
            >
              Better Auth for classifieds
            </h2>
            <p className="mt-3 text-muted-foreground">
              Authentication is not a bolt-on: the auth layer, the REST API, and the MCP server
              share one actor model with server-enforced role boundaries.
            </p>
          </div>
          <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border/70 bg-card">
            {SECURITY_ROWS.map((row) => {
              const Icon = row.icon;
              return (
                <li key={row.title} className="flex gap-3 p-4">
                  <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="flex flex-col gap-0.5">
                    <p className="text-sm font-medium text-foreground">{row.title}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{row.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* opentrove-ops teaser */}
        <Card className="self-start">
          <CardHeader>
            <CardTitle className="font-display">opentrove-ops — the admin plane</CardTitle>
            <CardDescription>
              Moderation queue with risk-ranked triage, trust inspector, reports, users,
              transactions, webhooks, audit logs, and analytics — 11 modules behind one RBAC gate.
              Phase 9B adds the collapsible sidebar, command palette, and keyboard triage (J/K, A/R)
              on this very surface.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-muted/40 p-3">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <Gauge aria-hidden="true" className="size-3.5 text-primary" />
                  Moderation queue
                </span>
                <span className="text-muted-foreground">
                  Risk-ranked, bulk approve/reject, flagged badges
                </span>
              </div>
              <div className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-muted/40 p-3">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <Ban aria-hidden="true" className="size-3.5 text-primary" />
                  User investigations
                </span>
                <span className="text-muted-foreground">
                  Trust scores, ban dialog, role changes
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild className="royal-gradient border-0 text-primary-foreground">
                <Link href="/auth/sign-in">
                  Try Admin Ops
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </Button>
              <a
                href={`${DOCS_URL}/admin/overview`}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-primary hover:underline"
              >
                Ops documentation
              </a>
            </div>
            <p className="text-xs text-muted-foreground">
              Demo admin: <span className="font-mono">admin@opentrove.dev</span> — one-click login
              on the sign-in page.
            </p>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
