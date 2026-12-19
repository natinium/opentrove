/**
 * API actor resolution & guards for `/api/v1/*`.
 *
 * Three authentication strategies resolve to a single `ApiActor`:
 *  1. session cookie  (browser, `better-auth.session_token`)
 *  2. `Authorization: Bearer <token>` (server-to-server session token)
 *  3. `x-api-key: <key>` (Better Auth `apiKey()` plugin, permission-scoped)
 *
 * Guards: `requireActor`, `requireAdmin` (admin|moderator), `assertNotBanned`,
 * `requireOwnershipOrAdmin`, and a Postgres-backed `rateLimit()` using the
 * `rate_limit_buckets` table with an atomic upsert.
 */
import { OpenTroveError } from "@opentrove/core";
import { getDb, type User, user } from "@opentrove/db";
import { eq, sql } from "drizzle-orm";
import { getAuth } from "./auth";

export type AuthVia = "session" | "bearer" | "api-key";

/** The resolved identity behind a request. */
export interface ApiActor {
  userId: string;
  handle: string;
  name: string;
  email: string;
  role: string;
  via: AuthVia;
  kycStatus: User["kycStatus"];
  trustScore: number;
  banned: boolean;
  banReason: string | null;
  banExpires: Date | null;
  /** Present only for `x-api-key` actors. */
  apiKeyId?: string;
  apiKeyName?: string | null;
  /** `null` means an unrestricted key. */
  apiKeyPermissions?: Record<string, string[]> | null;
  /** Permission check, `resource:action` (e.g. `listings:create`). */
  hasPermission: (permission: string) => boolean;
}

/** Columns needed to build an actor (session users and API-key owners). */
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

type ActorRow = {
  id: string;
  handle: string;
  name: string;
  email: string;
  role: string;
  kycStatus: User["kycStatus"];
  trustScore: number;
  banned: boolean;
  banReason: string | null;
  banExpires: Date | null;
};

function toActor(
  dbUser: ActorRow,
  via: AuthVia,
  apiKey?: { id: string; name: string | null; permissions: Record<string, string[]> | null },
): ApiActor {
  const permissions = apiKey?.permissions ?? null;
  const hasPermission = (permission: string): boolean => {
    if (via !== "api-key") return true; // signed-in users act with full account rights
    if (permissions === null) return true; // unrestricted key
    const separatorIndex = permission.indexOf(":");
    if (separatorIndex <= 0) return false;
    const resource = permission.slice(0, separatorIndex);
    const action = permission.slice(separatorIndex + 1);
    const allowed = permissions[resource] ?? permissions["*"];
    if (!allowed) return false;
    return allowed.includes(action) || allowed.includes("*");
  };
  return {
    ...dbUser,
    userId: dbUser.id,
    via,
    ...(apiKey
      ? { apiKeyId: apiKey.id, apiKeyName: apiKey.name, apiKeyPermissions: apiKey.permissions }
      : {}),
    hasPermission,
  };
}

/**
 * Resolves the actor for a request, or `null` when no valid credentials are
 * present. Invalid keys/tokens resolve to `null` so routes can decide
 * between 401 and anonymous access themselves.
 *
 * Machine credentials are accepted through both the `x-api-key` header and
 * `Authorization: Bearer ot_...` (the `ot_` prefix marks API keys, keeping
 * them distinct from session bearer tokens).
 */
export async function resolveApiActor(request: Request): Promise<ApiActor | null> {
  const apiKeyHeader = request.headers.get("x-api-key");
  const bearerHeader = request.headers.get("authorization");
  const bearerToken = bearerHeader?.startsWith("Bearer ")
    ? bearerHeader.slice("Bearer ".length).trim()
    : null;
  const bearerIsApiKey = bearerToken?.startsWith("ot_") ?? false;

  // 1) API key strategy (explicit machine credentials).
  if (apiKeyHeader || bearerIsApiKey) {
    const key = apiKeyHeader ?? bearerToken;
    if (!key) return null;
    const result = await getAuth().api.verifyApiKey({ body: { key } });
    if (result.valid && result.key) {
      const [owner] = await getDb()
        .select(ACTOR_COLUMNS)
        .from(user)
        .where(eq(user.id, result.key.referenceId))
        .limit(1);
      if (!owner) return null;
      return toActor(owner, "api-key", {
        id: result.key.id,
        name: result.key.name,
        permissions: (result.key.permissions as Record<string, string[]> | null) ?? null,
      });
    }
    return null;
  }

  // 2+3) Session cookie / Bearer token via Better Auth `getSession`.
  // With the `bearer()` plugin enabled, getSession resolves both the
  // session cookie and `Authorization: Bearer` tokens.
  if (bearerHeader || request.headers.get("cookie")) {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (session?.user) {
      const u = session.user as Record<string, unknown>;
      const row: ActorRow = {
        id: String(u.id),
        handle: String(u.handle ?? ""),
        name: String(u.name ?? ""),
        email: String(u.email ?? ""),
        role: String(u.role ?? "user"),
        kycStatus: (u.kycStatus as User["kycStatus"]) ?? "unverified",
        trustScore: Number(u.trustScore ?? 80),
        banned: Boolean(u.banned),
        banReason: (u.banReason as string | null) ?? null,
        banExpires: (u.banExpires as Date | null) ?? null,
      };
      return toActor(row, bearerHeader ? "bearer" : "session");
    }
  }
  return null;
}

/** Throws `UNAUTHORIZED` unless an actor resolved. */
export function requireActor(actor: ApiActor | null): ApiActor {
  if (!actor) {
    throw OpenTroveError.unauthorized();
  }
  return actor;
}

/** Admin-plane access: `admin` or `moderator` staff roles only. */
export function requireAdmin(actor: ApiActor | null): ApiActor {
  const resolved = requireActor(actor);
  if (resolved.role !== "admin" && resolved.role !== "moderator") {
    throw OpenTroveError.forbidden("This endpoint requires an admin or moderator role");
  }
  return resolved;
}

/**
 * Rejects banned actors. A ban whose `banExpires` has passed no longer
 * blocks the actor (the Better Auth admin plugin lifts it on expiry).
 */
export function assertNotBanned(actor: ApiActor): ApiActor {
  if (actor.banned) {
    const expired = actor.banExpires !== null && actor.banExpires.getTime() <= Date.now();
    if (!expired) {
      throw new OpenTroveError("FORBIDDEN", "Your account is banned", {
        reason: actor.banReason,
        banExpires: actor.banExpires,
      });
    }
  }
  return actor;
}

/** Ownership check with admin/moderator override. */
export function requireOwnershipOrAdmin(actor: ApiActor, ownerId: string): void {
  const isStaff = actor.role === "admin" || actor.role === "moderator";
  if (!isStaff && actor.userId !== ownerId) {
    throw OpenTroveError.forbidden("You do not own this resource");
  }
}

export interface RateLimitOptions {
  /** Max requests per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  count: number;
  limit: number;
  retryAfterMs: number;
}

/**
 * Postgres-backed fixed-window rate limiter. A single atomic upsert on
 * `rate_limit_buckets` keeps it correct across concurrent lambdas —
 * no external service needed at OpenTrove's scale.
 */
export async function rateLimit(
  bucketKey: string,
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  const db = getDb();
  const rows = await db.execute<{ count: number; window_expires_at: Date }>(sql`
    insert into rate_limit_buckets (key, count, window_expires_at)
    values (${bucketKey}, 1, now() + make_interval(secs => ${options.windowMs / 1000}))
    on conflict (key) do update set
      count = case
        when rate_limit_buckets.window_expires_at <= now() then 1
        else rate_limit_buckets.count + 1
      end,
      window_expires_at = case
        when rate_limit_buckets.window_expires_at <= now() then now() + make_interval(secs => ${options.windowMs / 1000})
        else rate_limit_buckets.window_expires_at
      end
    returning count, window_expires_at
  `);
  const row = rows.rows[0];
  if (!row) {
    // The upsert cannot legitimately return zero rows; treat defensively.
    return { count: 1, limit: options.limit, retryAfterMs: 0 };
  }
  const count = Number(row.count);
  const expiresAt = new Date(row.window_expires_at);
  const retryAfterMs = Math.max(0, expiresAt.getTime() - Date.now());
  if (count > options.limit) {
    throw new OpenTroveError("RATE_LIMITED", "Too many requests, slow down", {
      limit: options.limit,
      retryAfterMs,
    });
  }
  return { count, limit: options.limit, retryAfterMs };
}
