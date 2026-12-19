/**
 * API-key actor resolution against the live Neon dev branch.
 *
 * Inserts user + apikey rows directly (Better Auth hashing via the
 * plugin's own `defaultKeyHasher`), then exercises
 * `resolveMcpActorFromApiKey` for the grant, scope, disabled, expired,
 * and unknown-key paths. Skips cleanly in CI (no DATABASE_URL).
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

for (const file of [".env.local", ".env"]) {
  const envUrl = new URL(`../../../../${file}`, import.meta.url);
  if (existsSync(envUrl)) {
    config({ path: fileURLToPath(envUrl), override: true });
  }
}

import { defaultKeyHasher } from "@better-auth/api-key";
import { apikey, ensureDatabaseReady, getDb, user } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { resolveMcpActorFromApiKey } from "../auth";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];
let unrestrictedKey = "";
let scopedKey = "";

async function createUser(role: string, handle: string): Promise<string> {
  const db = getDb();
  const [row] = await db
    .insert(user)
    .values({
      name: `MCP ${role}`,
      email: `mcp-${handle}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`,
      handle,
      role,
      kycStatus: "verified",
      trustScore: 90,
    })
    .returning();
  if (!row) throw new Error("insert user failed");
  createdUserIds.push(row.id);
  return row.id;
}

async function createKeyRow(
  userId: string,
  rawKey: string,
  permissions: Record<string, string[]> | null,
  overrides: { enabled?: boolean; expiresAt?: Date | null } = {},
): Promise<void> {
  const db = getDb();
  await db.insert(apikey).values({
    name: `mcp-test-${rawKey.slice(-6)}`,
    start: rawKey.slice(0, 8),
    prefix: "ot_",
    key: await defaultKeyHasher(rawKey),
    referenceId: userId,
    enabled: overrides.enabled ?? true,
    expiresAt: overrides.expiresAt === undefined ? null : overrides.expiresAt,
    permissions,
  });
}

integration("resolveMcpActorFromApiKey", () => {
  beforeAll(async () => {
    await ensureDatabaseReady();
    const owner = await createUser("user", `mcpown${Date.now() % 100000}`);
    const admin = await createUser("admin", `mcpadm${Date.now() % 100000}`);
    unrestrictedKey = `ot_mcp_test_unrestricted_${Date.now()}`;
    scopedKey = `ot_mcp_test_scoped_${Date.now()}`;
    await createKeyRow(owner, unrestrictedKey, null);
    await createKeyRow(admin, scopedKey, { listings: ["search"], users: ["*"] });
  });

  afterAll(async () => {
    if (createdUserIds.length === 0) return;
    const db = getDb();
    // Api key rows cascade with their owner (referenceId -> user.id).
    for (const id of createdUserIds) {
      await db
        .delete(user)
        .where(eq(user.id, id))
        .catch(() => {});
    }
  });

  it("resolves an unrestricted key to its owner with full permissions", async () => {
    const actor = await resolveMcpActorFromApiKey(getDb(), unrestrictedKey);
    expect(actor).not.toBeNull();
    expect(actor?.role).toBe("user");
    expect(actor?.via).toBe("api-key");
    expect(actor?.kycStatus).toBe("verified");
    expect(actor?.apiKeyPermissions).toBeNull();
    expect(actor?.hasPermission("chat:send")).toBe(true);
    expect(actor?.hasPermission("anything:at:all")).toBe(true);
  });

  it("enforces the key's permission scopes", async () => {
    const actor = await resolveMcpActorFromApiKey(getDb(), scopedKey);
    expect(actor).not.toBeNull();
    expect(actor?.role).toBe("admin");
    expect(actor?.apiKeyPermissions).toEqual({ listings: ["search"], users: ["*"] });
    expect(actor?.hasPermission("listings:search")).toBe(true);
    expect(actor?.hasPermission("users:manage")).toBe(true);
    expect(actor?.hasPermission("chat:send")).toBe(false);
  });

  it("rejects disabled, expired, and unknown keys", async () => {
    const db = getDb();
    const userId = await createUser("user", `mcpdis${Date.now() % 100000}`);
    const disabledKey = `ot_mcp_test_disabled_${Date.now()}`;
    await createKeyRow(userId, disabledKey, null, { enabled: false });
    expect(await resolveMcpActorFromApiKey(db, disabledKey)).toBeNull();

    const expiredKey = `ot_mcp_test_expired_${Date.now()}`;
    await createKeyRow(userId, expiredKey, null, { expiresAt: new Date(Date.now() - 1000) });
    expect(await resolveMcpActorFromApiKey(db, expiredKey)).toBeNull();

    expect(await resolveMcpActorFromApiKey(db, "ot_totally_unknown_key")).toBeNull();
    expect(await resolveMcpActorFromApiKey(db, "")).toBeNull();
  });
});
