/**
 * `(account)` route group: authenticated workspace (profile, settings,
 * Post Ad wizard, listing edit). Guarded server-side by Better Auth's
 * session API in addition to the optimistic `proxy.ts` cookie gate.
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { StorefrontShell } from "@/components/layout/storefront-shell";
import { getAuth } from "@/lib/auth";

export default async function AccountLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/auth/sign-in");
  }
  return <StorefrontShell>{children}</StorefrontShell>;
}
