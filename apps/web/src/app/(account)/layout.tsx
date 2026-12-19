/**
 * `(account)` route group: authenticated workspace (profile, settings,
 * Post Ad wizard, listing edit). Guarded server-side by Better Auth's
 * session API in addition to the optimistic `proxy.ts` cookie gate.
 *
 * `connection()` opts the whole segment into request-time rendering
 * (`cacheComponents`) before the session check runs.
 */

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { StorefrontShell } from "@/components/layout/storefront-shell";
import { getAuth } from "@/lib/auth";

/**
 * The account workspace is inherently request-scoped (session guard), so
 * the segment renders as a blocking route instead of a streamed shell.
 */
export const instant = false;

export default async function AccountLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/auth/sign-in");
  }
  return <StorefrontShell>{children}</StorefrontShell>;
}
