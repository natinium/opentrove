"use client";

/**
 * MCP Connect card (admin settings): the operator-facing variant of the
 * connection helper — documents that admin keys unlock the ops toolset
 * (moderation queue, risk dossiers, reports, KYC, bans, KPIs, audit).
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminMcpConnectCard() {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const endpoint = origin ? `${origin}/api/mcp` : "/api/mcp";
  const stdioCommand = `pnpm --filter @opentrove/mcp mcp:stdio -- --api-key ot_...`;

  const copy = (value: string) => {
    void navigator.clipboard?.writeText(value).then(() => toast.success("Copied to clipboard"));
  };

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4 text-primary"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="5" cy="12" r="2.2" />
            <circle cx="19" cy="6" r="2.2" />
            <circle cx="19" cy="18" r="2.2" />
            <path d="M7.2 12h4.3m0 0 5-4.5m-5 4.5 5 4.5" />
          </svg>
          Ops via MCP
        </CardTitle>
        <CardDescription>
          Drive <code className="font-mono text-[11px]">opentrove-ops</code> from an AI agent with
          an admin/moderator key: moderation queue, risk dossiers, abuse reports, KYC badges, bans,
          platform KPIs, and the audit trail.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">MCP endpoint</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg border border-border/60 bg-muted/40 px-3 py-2 font-mono text-xs">
              {endpoint}
            </code>
            <Button variant="outline" size="sm" onClick={() => copy(endpoint)}>
              Copy
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">Stdio server</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg border border-border/60 bg-muted/40 px-3 py-2 font-mono text-xs">
              {stdioCommand}
            </code>
            <Button variant="outline" size="sm" onClick={() => copy(stdioCommand)}>
              Copy
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Every admin MCP action is audited exactly like the ops UI: moderation decisions, KYC
          changes, bans, and report resolutions land in the audit log with your identity.
        </p>
      </CardContent>
    </Card>
  );
}
