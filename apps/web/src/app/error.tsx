"use client";

/**
 * Global error boundary: reports the failure, offers a retry, and keeps an
 * exit path to the landing page. Ships in Phase 9A (v1 gap).
 */
import { Home, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>) {
  useEffect(() => {
    // Surface the digest in the console so ops can correlate with server logs.
    console.error("Unhandled route error", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="nebula-gradient nebula-stars flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <p className="font-mono text-sm text-white/50">
        {error.digest ? `error ${error.digest}` : "error"}
      </p>
      <h1 className="font-display max-w-md text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Something misfired on our side
      </h1>
      <p className="max-w-md text-sm text-white/70">
        The request failed unexpectedly. Retrying usually fixes transient database hiccups; the
        failure was logged for the operators.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild className="royal-gradient border-0 text-primary-foreground">
          <button type="button" onClick={reset}>
            <RefreshCw aria-hidden="true" className="size-4" />
            Try again
          </button>
        </Button>
        <Button
          asChild
          variant="outline"
          className="border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white"
        >
          <Link href="/">
            <Home aria-hidden="true" className="size-4" />
            Exit to the landing page
          </Link>
        </Button>
      </div>
    </div>
  );
}
