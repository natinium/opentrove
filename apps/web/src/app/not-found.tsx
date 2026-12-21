/**
 * Global 404 boundary: Deep Nebula aesthetic, clear next actions back to
 * the landing page and the marketplace. Ships in Phase 9A (v1 gap).
 */
import { Compass, Home } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="nebula-gradient nebula-stars flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <p className="font-mono text-sm text-white/50">404</p>
      <h1 className="font-display max-w-md text-3xl font-bold tracking-tight text-white sm:text-4xl">
        This page drifted out of orbit
      </h1>
      <p className="max-w-md text-sm text-white/70">
        The listing may have sold, the URL may be stale, or the route never existed. The marketplace
        is still right where you left it.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild className="royal-gradient border-0 text-primary-foreground">
          <Link href="/">
            <Home aria-hidden="true" className="size-4" />
            Back to the landing page
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          className="border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white"
        >
          <Link href="/explore">
            <Compass aria-hidden="true" className="size-4" />
            Explore the marketplace
          </Link>
        </Button>
      </div>
    </div>
  );
}
