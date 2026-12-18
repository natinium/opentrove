"use client";

/**
 * MCP Connect card (account settings): tells signed-in users how to wire
 * an AI agent into OpenTrove — the Streamable-HTTP endpoint URL and the
 * stdio CLI command, authenticated with an `ot_` key minted in the
 * Developer & MCP API Keys panel above.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 truncate rounded-lg border border-border/60 bg-muted/40 px-3 py-2 font-mono text-xs">
          {value}
        </code>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(value)
              .then(() => toast.success("Copied to clipboard"));
          }}
        >
          Copy
        </Button>
      </div>
    </div>
  );
}

export function McpConnectCard() {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const endpoint = origin ? `${origin}/api/mcp` : "/api/mcp";
  const stdioCommand = `pnpm --filter @opentrove/mcp mcp:stdio -- --api-key ot_...`;

  return (
    <Card>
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
          Connect AI Agents (MCP)
        </CardTitle>
        <CardDescription>
          Point Claude Desktop, Claude Code, or Cursor at the dual-role{" "}
          <code className="font-mono text-[11px]">opentrove-mcp</code> server using an{" "}
          <code className="font-mono text-[11px]">ot_…</code> key from the panel above.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <CopyRow label="HTTP endpoint (Streamable HTTP / JSON-RPC)" value={endpoint} />
        <CopyRow label="Stdio server (direct database connection)" value={stdioCommand} />
        <p className="text-xs text-muted-foreground">
          Your role travels with the key: user keys get buyer/seller tools (search, trust,
          watchlist, chat, posting); admin keys additionally unlock moderation, KYC, reports, and
          platform KPIs. Scoped keys only see the tool scopes they carry.
        </p>
      </CardContent>
    </Card>
  );
}
