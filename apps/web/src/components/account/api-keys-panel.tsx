"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
/**
 * Developer & MCP API keys panel: Better Auth `apiKey` client plugin —
 * list, mint scoped `ot_…` keys (one-time secret copy modal), revoke.
 * Keys work with `@opentrove/client` (`apiKey: "ot_..."`) and the Phase 6
 * MCP server.
 */
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

interface ApiKeyRow {
  id: string;
  name: string | null | undefined;
  start: string | null | undefined;
  createdAt: Date;
  expiresAt: Date | null | undefined;
}

export function ApiKeysPanel() {
  const [keyName, setKeyName] = useState("");
  const [freshSecret, setFreshSecret] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const keysQuery = useQuery({
    queryKey: ["api-keys"],
    queryFn: async () => {
      const { data, error } = await authClient.apiKey.list();
      if (error) throw error;
      return (data?.apiKeys ?? []) as ApiKeyRow[];
    },
  });

  const createKey = async () => {
    const name = keyName.trim() || "My opentrove key";
    setCreating(true);
    const { data, error } = await authClient.apiKey.create({ name });
    setCreating(false);
    if (error || !data) {
      toast.error(error?.message || "Could not create the key.");
      return;
    }
    setFreshSecret(data.key);
    setKeyName("");
    await keysQuery.refetch();
  };

  const revoke = async (id: string) => {
    const { error } = await authClient.apiKey.delete({ keyId: id });
    if (error) {
      toast.error(error.message || "Could not revoke the key.");
      return;
    }
    toast.success("Key revoked");
    await keysQuery.refetch();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display">
          <KeyRound aria-hidden="true" className="size-4 text-primary" />
          Developer &amp; MCP API Keys
        </CardTitle>
        <CardDescription>
          Mint scoped <code className="font-mono text-[11px]">ot_…</code> keys for the typed SDK (
          <code className="font-mono text-[11px]">@opentrove/client</code>) or the MCP server.
          Secrets are shown exactly once.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-end gap-2">
          <div className="flex-1 flex-col gap-1.5">
            <Label htmlFor="api-key-name">Key name</Label>
            <Input
              id="api-key-name"
              placeholder="Portfolio demo key"
              value={keyName}
              onChange={(event) => setKeyName(event.target.value)}
              maxLength={60}
            />
          </div>
          <Button
            onClick={() => void createKey()}
            disabled={creating}
            className="royal-gradient border-0 text-primary-foreground"
          >
            {creating ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <Plus aria-hidden="true" className="size-4" />
            )}
            Create Key
          </Button>
        </div>

        <div className="flex flex-col divide-y divide-border/60 rounded-lg border border-border/60">
          {keysQuery.isLoading ? (
            <p className="p-3 text-xs text-muted-foreground">Loading keys…</p>
          ) : keysQuery.data && keysQuery.data.length > 0 ? (
            keysQuery.data.map((key) => (
              <div key={key.id} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{key.name || "Unnamed key"}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {key.start ? `${key.start}…` : "ot_…"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Revoke ${key.name || "key"}`}
                  className="text-destructive hover:text-destructive"
                  onClick={() => void revoke(key.id)}
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  Revoke
                </Button>
              </div>
            ))
          ) : (
            <p className="p-3 text-xs text-muted-foreground">
              No keys yet. Mint one to script the API or wire up MCP tools.
            </p>
          )}
        </div>
      </CardContent>

      {/* One-time secret modal */}
      <Dialog open={freshSecret !== null} onOpenChange={(open) => !open && setFreshSecret(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Copy your key now</DialogTitle>
            <DialogDescription>
              For security, the full secret is shown only this once. Store it in your password
              manager or environment variables.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg border border-border/60 bg-muted/40 px-3 py-2 font-mono text-xs">
              {freshSecret}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(freshSecret ?? "")
                  .then(() => toast.success("API key copied to clipboard"));
              }}
            >
              <Copy aria-hidden="true" className="size-3.5" />
              Copy
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
