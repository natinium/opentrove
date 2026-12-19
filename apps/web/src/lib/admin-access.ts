/**
 * Admin plane RBAC helpers. Shared by the `(admin)` server layout (the
 * authoritative gate) and unit tests, so the rule is asserted exactly
 * once: staff (admin or moderator) accounts in good standing may enter;
 * everyone else — including banned staff — gets the 403 screen.
 */

export interface AdminGateUser {
  id?: string;
  name?: string | null;
  handle?: string | null;
  email?: string;
  role: string;
  banned: boolean;
}

/** `true` when the user may pass the `/admin` layout gate. */
export function canAccessAdmin(user: AdminGateUser | null | undefined): boolean {
  if (!user) return false;
  if (user.banned) return false;
  return user.role === "admin" || user.role === "moderator";
}
