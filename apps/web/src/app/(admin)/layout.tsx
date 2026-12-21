/**
 * `(admin)` route group: the standalone `opentrove-ops` control plane.
 *
 * The server-side guard is the authoritative RBAC gate — `proxy.ts` only
 * performs the optimistic cookie check. Regular users (and banned staff)
 * get the 403 screen with zero admin chrome; unauthenticated visitors are
 * redirected to sign-in with a `next` hint. `connection()` opts the
 * segment into request-time rendering (`cacheComponents`) before the
 * session read. The `sidebar_state` cookie (written by the shadcn
 * `<SidebarProvider>` on every toggle, 7-day max-age) seeds the
 * collapse state server-side so the first paint matches.
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminDenied } from "@/components/admin/admin-denied";
import { AdminShell } from "@/components/admin/admin-shell";
import { canAccessAdmin } from "@/lib/admin-access";
import { getAuth } from "@/lib/auth";

/**
 * The admin plane is inherently request-scoped (session guard), so the
 * segment renders as a blocking route instead of a streamed shell.
 */
export const instant = false;

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const [session, cookieStore] = await Promise.all([
    getAuth().api.getSession({ headers: await headers() }),
    cookies(),
  ]);
  if (!session?.user) {
    redirect("/auth/sign-in?next=/admin");
  }
  const user = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    handle: "handle" in session.user ? ((session.user.handle as string) ?? null) : null,
    role: session.user.role,
    banned: session.user.banned,
  };
  if (!canAccessAdmin(user)) {
    return <AdminDenied />;
  }
  const sidebarCookie = cookieStore.get("sidebar_state")?.value;
  const defaultOpen = sidebarCookie !== "false";
  return (
    <AdminShell user={user} role={session.user.role} defaultOpen={defaultOpen}>
      {children}
    </AdminShell>
  );
}
