/**
 * 403 Access Denied screen for the `(admin)` plane. Rendered instead of
 * any admin chrome so regular users never see a single module, sidebar
 * link, or data row.
 */
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function AdminDenied() {
  return (
    <main
      id="main-content"
      className="nebula-gradient flex min-h-dvh items-center justify-center px-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-border/40 bg-card/80 p-8 text-center shadow-2xl backdrop-blur">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-destructive/10">
          <ShieldAlert aria-hidden="true" className="size-7 text-destructive" />
        </div>
        <h1 className="font-display text-2xl font-bold text-foreground">403 — Access Denied</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          The <span className="font-semibold text-foreground">opentrove-ops</span> control plane is
          restricted to platform admins and moderators. Your account does not carry either role.
        </p>
        <Button asChild className="mt-6 w-full sm:w-auto">
          <Link href="/explore">Back to the marketplace</Link>
        </Button>
      </div>
    </main>
  );
}
