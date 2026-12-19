"use client";

import { BRAND_GRADIENTS, BRAND_TOKENS } from "@opentrove/core";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

/**
 * Interactive Deep Nebula brand swatch grid: renders the canonical design
 * tokens imported straight from `@opentrove/core` (the same source the
 * storefront and MCP server consume) with click-to-copy HEX values.
 */
export function BrandSwatchGrid() {
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(label: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div className="not-prose grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {BRAND_TOKENS.map((token) => (
        <div key={token.name} className="rounded-lg border border-fd-border p-3">
          <div className="flex gap-2">
            {(["light", "dark"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                title={`Copy ${token.name} (${mode}) = ${token[mode]}`}
                onClick={() => void copy(`${token.name}-${mode}`, token[mode])}
                className="group relative h-14 flex-1 rounded-md border border-fd-border transition-transform hover:scale-[1.03]"
                style={{ background: token[mode] }}
              >
                {copied === `${token.name}-${mode}` ? (
                  <Check className="absolute inset-0 m-auto size-4 text-white drop-shadow" />
                ) : (
                  <Copy className="absolute inset-0 m-auto size-3.5 text-white/0 drop-shadow transition-colors group-hover:text-white/80" />
                )}
              </button>
            ))}
          </div>
          <p className="mt-2 font-mono text-xs font-semibold">{token.name}</p>
          <p className="font-mono text-[10px] text-fd-muted-foreground">
            L {token.light} · D {token.dark}
          </p>
          <p className="mt-1 text-[10px] text-fd-muted-foreground">{token.usage}</p>
        </div>
      ))}
    </div>
  );
}

/** The three signature gradients, rendered from `BRAND_GRADIENTS`. */
export function BrandGradientRow() {
  return (
    <div className="not-prose grid gap-3 sm:grid-cols-3">
      {Object.entries(BRAND_GRADIENTS).map(([name, value]) => (
        <div key={name} className="rounded-lg border border-fd-border p-3">
          <div className="h-16 rounded-md" style={{ background: value }} />
          <p className="mt-2 font-mono text-xs font-semibold">{name}</p>
          <p className="font-mono text-[10px] text-fd-muted-foreground">
            {String(value).replace(/^linear-gradient/, "")}
          </p>
        </div>
      ))}
    </div>
  );
}
