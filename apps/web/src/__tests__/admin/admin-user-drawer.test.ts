/**
 * `GET /api/v1/admin/users/[id]` — the User Investigation endpoint
 * (Phase 9B): 403 for non-admin callers, never leaks session tokens or API
 * key hashes, and returns the aggregated listings/reports/sessions payload.
 * Follows the repo's skipIf-no-DB pattern (skips when `DATABASE_URL` is
 * absent, e.g. the CI-mode simulation sandbox).
 */
import { beforeAll, describe, expect, it } from "vitest";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("GET /api/v1/admin/users/[id] — investigation payload", () => {
  let adminEmail = "";
  let userEmail = "";
  let baseUrl = "";
  let serverUp = false;

  beforeAll(async () => {
    adminEmail = process.env.OT_TEST_ADMIN_EMAIL ?? "admin@opentrove.dev";
    userEmail = process.env.OT_TEST_USER_EMAIL ?? "elena.vance@opentrove.dev";
    // `localhost` (not 127.0.0.1) matches BETTER_AUTH_URL so Better Auth's
    // CSRF origin check accepts the sign-in POST (Phase 5 contract).
    baseUrl = process.env.OT_TEST_BASE_URL ?? "http://localhost:3000";
    // These journeys need the running app + demo seed (same contract as the
    // Phase 5 integration runner). Skip cleanly when no server is up.
    serverUp = await fetch(`${baseUrl}/api/v1/health`)
      .then((response) => response.ok)
      .catch(() => false);
  });

  const needsServer = (ctx: { skip: () => void }) => {
    if (!serverUp) ctx.skip();
  };

  async function signIn(email: string): Promise<{ cookie: string; userId: string } | null> {
    const password = process.env.OT_TEST_PASSWORD ?? "Demo1234!";
    const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) return null;
    const setCookie = response.headers.get("set-cookie") ?? "";
    const payload = (await response.json()) as { user?: { id?: string } };
    return { cookie: setCookie.split(";")[0] ?? "", userId: payload.user?.id ?? "" };
  }

  it("aggregates the investigation payload for an admin caller without leaking secrets", async (ctx) => {
    needsServer(ctx);
    const admin = await signIn(adminEmail);
    expect(admin, "admin demo account must be seeded").not.toBeNull();
    const member = await signIn(userEmail);
    expect(member, "member demo account must be seeded").not.toBeNull();

    const response = await fetch(`${baseUrl}/api/v1/admin/users/${member?.userId}`, {
      headers: { cookie: admin?.cookie ?? "" },
    });
    expect(response.status).toBe(200);

    const body = (await response.json()) as { data: Record<string, unknown> };
    const payload = body.data;

    // Shape: aggregated sections all present.
    expect(payload.user).toBeTruthy();
    expect(payload.listingsSummary).toHaveProperty("counts");
    expect(payload.listingsSummary).toHaveProperty("recent");
    expect(payload.reportsSummary).toHaveProperty("counts");
    expect(Array.isArray(payload.auditLogs)).toBe(true);
    expect(Array.isArray(payload.sessions)).toBe(true);
    expect(Array.isArray(payload.apiKeys)).toBe(true);

    // Security: no session tokens, no API-key hashes/keys anywhere.
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('"token"');
    for (const session of payload.sessions as Array<Record<string, unknown>>) {
      expect(Object.keys(session)).not.toContain("token");
    }
    for (const key of payload.apiKeys as Array<Record<string, unknown>>) {
      expect(Object.keys(key)).not.toContain("key");
      expect(Object.keys(key)).not.toContain("permissions");
      expect(Object.keys(key)).not.toContain("hash");
    }
  });

  it("rejects non-admin callers with 403", async (ctx) => {
    needsServer(ctx);
    const member = await signIn(userEmail);
    expect(member).not.toBeNull();
    const response = await fetch(`${baseUrl}/api/v1/admin/users/${member?.userId}`, {
      headers: { cookie: member?.cookie ?? "" },
    });
    expect(response.status).toBe(403);
  });

  it("404s unknown user ids for admins", async (ctx) => {
    needsServer(ctx);
    const admin = await signIn(adminEmail);
    expect(admin).not.toBeNull();
    const response = await fetch(`${baseUrl}/api/v1/admin/users/does-not-exist`, {
      headers: { cookie: admin?.cookie ?? "" },
    });
    expect(response.status).toBe(404);
  });
});
