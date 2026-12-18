/**
 * API-key actor resolution for the direct (no-HTTP) MCP transports.
 *
 * The Better Auth `apiKey()` plugin stores keys hashed as
 * base64url(SHA-256(key)). The plugin exports its own hasher, so the
 * lookup below stays byte-identical with keys minted through the web
 * app's settings UI. Permission scoping mirrors
 * `apps/web/src/lib/permissions.ts` (kept structurally identical on
 * purpose: the MCP package must not import from the app).
 */
import { defaultKeyHasher } from "@better-auth/api-key";
import { apikey, type OpenTroveDatabase, user } from "@opentrove/db";
import { eq } from "drizzle-orm";

import type { McpActor } from "./types";

/** Columns needed to build an actor (same projection as the REST API). */
const ACTOR_COLUMNS = {
  id: user.id,
  handle: user.handle,
  name: user.name,
  email: user.email,
  role: user.role,
  kycStatus: user.kycStatus,
  trustScore: user.trustScore,
  banned: user.banned,
  banReason: user.banReason,
  banExpires: user.banExpires,
};

interface ApiKeyRowLike {
  id: string;
  name: string | null;
  permissions: unknown;
}

/**
 * Builds the API-key permission predicate: scoped keys require
 * `resource:action` coverage (`*` wildcards respected); `null`
 * permissions mean an unrestricted key.
 */
function buildHasPermission(
  via: McpActor["via"],
  permissions: Record<string, string[]> | null,
): (permission: string) => boolean {
  return (permission: string): boolean => {
    if (via !== "api-key") return true;
    if (permissions === null) return true;
    const separatorIndex = permission.indexOf(":");
    if (separatorIndex <= 0) return false;
    const resource = permission.slice(0, separatorIndex);
    const action = permission.slice(separatorIndex + 1);
    const allowed = permissions[resource] ?? permissions["*"];
    if (!allowed) return false;
    return allowed.includes(action) || allowed.includes("*");
  };
}

function toMcpActor(
  row: {
    id: string;
    handle: string;
    name: string;
    email: string;
    role: string;
    kycStatus: string;
    trustScore: number;
    banned: boolean;
    banReason: string | null;
    banExpires: Date | null;
  },
  via: McpActor["via"],
  apiKey?: ApiKeyRowLike,
): McpActor {
  const permissions =
    apiKey?.permissions &&
    typeof apiKey.permissions === "object" &&
    !Array.isArray(apiKey.permissions)
      ? (apiKey.permissions as Record<string, string[]>)
      : null;
  return {
    userId: row.id,
    handle: row.handle,
    name: row.name,
    email: row.email,
    role: row.role,
    kycStatus: row.kycStatus,
    trustScore: row.trustScore,
    banned: row.banned,
    banReason: row.banReason,
    banExpires: row.banExpires,
    via,
    ...(apiKey
      ? { apiKeyId: apiKey.id, apiKeyName: apiKey.name, apiKeyPermissions: permissions }
      : {}),
    hasPermission: buildHasPermission(via, permissions),
  };
}

/**
 * Resolves a Better Auth `ot_` API key against the database directly —
 * for the stdio CLI and other deployments that own the database but not
 * the web app's Better Auth instance. Returns `null` when the key is
 * unknown, disabled, or expired.
 */
export async function resolveMcpActorFromApiKey(
  db: OpenTroveDatabase,
  key: string,
): Promise<McpActor | null> {
  if (!key.trim()) return null;
  const hashed = await defaultKeyHasher(key);
  const [keyRow] = await db.select().from(apikey).where(eq(apikey.key, hashed)).limit(1);
  if (!keyRow) return null;
  if (!keyRow.enabled) return null;
  if (keyRow.expiresAt && keyRow.expiresAt.getTime() <= Date.now()) return null;

  const [owner] = await db
    .select(ACTOR_COLUMNS)
    .from(user)
    .where(eq(user.id, keyRow.referenceId ?? ""))
    .limit(1);
  if (!owner) return null;
  return toMcpActor(owner, "api-key", {
    id: keyRow.id,
    name: keyRow.name,
    permissions: keyRow.permissions,
  });
}

export { buildHasPermission, toMcpActor };
