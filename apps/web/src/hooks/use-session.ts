"use client";

/**
 * Typed Better Auth session hook. `inferAdditionalFields` on the client
 * keeps marketplace fields (`role`, `trustScore`, `handle`, …) fully typed.
 */
import { authClient } from "@/lib/auth-client";

export type SessionUser = NonNullable<ReturnType<typeof useSession>["user"]>;

export function useSession() {
  const { data, isPending } = authClient.useSession();
  return {
    session: data ?? null,
    user: data?.user ?? null,
    isPending,
    isAuthenticated: Boolean(data?.user),
  };
}
