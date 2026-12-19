"use client";

import { Check, Copy, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

/**
 * AI-ready docs actions rendered on every Markdown docs page: copy the raw
 * Markdown of the current page (`/md/...` store) or open the full corpus
 * (`/llms-full.txt`) that coding assistants ingest.
 */
export function DocsAiActions() {
  const pathname = usePathname();
  const [copied, setCopied] = useState(false);

  const markdownUrl = `/md${pathname === "/docs" ? "/docs" : pathname}`;

  async function copyMarkdown(): Promise<void> {
    try {
      const response = await fetch(markdownUrl);
      if (!response.ok) throw new Error(String(response.status));
      await navigator.clipboard.writeText(await response.text());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        onClick={() => void copyMarkdown()}
        className="inline-flex items-center gap-1.5 rounded-md border border-fd-border px-2.5 py-1 text-fd-muted-foreground transition-colors hover:text-fd-foreground"
      >
        {copied ? (
          <Check aria-hidden="true" className="size-3.5" />
        ) : (
          <Copy aria-hidden="true" className="size-3.5" />
        )}
        {copied ? "Copied" : "Copy Markdown"}
      </button>
      <Link
        href="/llms-full.txt"
        className="inline-flex items-center gap-1.5 rounded-md border border-fd-border px-2.5 py-1 text-fd-muted-foreground transition-colors hover:text-fd-foreground"
      >
        <Sparkles aria-hidden="true" className="size-3.5" />
        Open in AI / llms.txt
      </Link>
    </div>
  );
}
