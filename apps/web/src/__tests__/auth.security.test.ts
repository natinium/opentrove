// @vitest-environment node
/**
 * Phase 3 auth & security verification against the live Neon `dev` branch:
 *
 * - Better Auth email sign-up produces RFC 4122 UUID user ids and sessions.
 * - Privilege escalation via the sign-up payload is impossible
 *   (`input: false` on role / KYC / trust fields).
 * - `resolveApiActor` authenticates session cookies, session bearer tokens,
 *   and `ot_`-prefixed API keys (both `x-api-key` and `Authorization`).
 * - Non-admin actors receive 403 on the admin control plane.
 * - Banned actors are blocked from mutations (403).
 *
 * Skips cleanly in CI (no DATABASE_URL).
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

import { getDb, seedUuid, user as userTable } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it } from "vitest";
import { GET as adminOverviewGet } from "@/app/api/v1/admin/overview/route";
import { POST as postListing } from "@/app/api/v1/listings/route";
import { getAuth } from "@/lib/auth";
import { resolveApiActor } from "@/lib/permissions";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const createdUserIds: string[] = [];

function requestWith(headers: Record<string, string>): NextRequest {
  return new NextRequest("http://localhost:3000/api/v1/health", {
    headers,
  });
}

integration("auth & security", () => {
  afterAll(async () => {
    for (const id of createdUserIds) {
      await getDb().delete(userTable).where(eq(userTable.id, id));
    }
  });

  it("signs up a fresh user with an RFC 4122 UUID id and a session token", async () => {
    const email = `signup-${Date.now()}@opentrove.test`;
    const result = await getAuth().api.signUpEmail({
      body: {
        name: "Test Signup",
        email,
        password: "sup3r-secret-pw!",
        handle: `hu${Date.now().toString(36)}`,
      },
    });
    expect(result.token).toBeTruthy();
    expect(result.user.id).toMatch(UUID_RE);
    expect(result.user.email).toBe(email);
    expect(result.user.handle).toBeTruthy();
    createdUserIds.push(result.user.id);
  });

  it("rejects privilege escalation fields in the sign-up payload", async () => {
    // `role` is admin-managed: the plugin rejects the request outright.
    await expect(
      getAuth().api.signUpEmail({
        body: {
          name: "Escalation Attempt",
          email: `escalate-role-${Date.now()}@opentrove.test`,
          password: "sup3r-secret-pw!",
          handle: `he${Date.now().toString(36)}`,
          role: "admin",
        } as never,
      }),
    ).rejects.toThrow();

    // Trust/KYC fields are `input: false`: accepted but discarded.
    const email = `escalate-trust-${Date.now()}@opentrove.test`;
    const result = await getAuth().api.signUpEmail({
      body: {
        name: "Escalation Attempt",
        email,
        password: "sup3r-secret-pw!",
        handle: `ht${Date.now().toString(36)}`,
        kycStatus: "verified",
        trustScore: 100,
        rating: "5.00",
        reviewsCount: 999,
        banned: false,
      } as never,
    });
    expect(result.user.role).toBe("user");
    expect(result.user.kycStatus).toBe("unverified");
    expect(result.user.trustScore).toBe(80);
    expect(result.user.rating).toBe("5.00");
    expect(result.user.reviewsCount).toBe(0);
    createdUserIds.push(result.user.id);
  });

  it("resolves bearer, session-cookie, and api-key actors", { timeout: 30_000 }, async () => {
    const email = `actors-${Date.now()}@opentrove.test`;
    const handle = `ha${Date.now().toString(36)}`;
    const signup = await getAuth().api.signUpEmail({
      body: { name: "Actor Test", email, password: "sup3r-secret-pw!", handle },
    });
    createdUserIds.push(signup.user.id);
    const signin = await getAuth().api.signInEmail({
      body: { email, password: "sup3r-secret-pw!" },
    });
    expect(signin.token).toBeTruthy();

    const bearer = await resolveApiActor(requestWith({ authorization: `Bearer ${signin.token}` }));
    expect(bearer?.via).toBe("bearer");
    expect(bearer?.userId).toBe(signup.user.id);

    // The browser flow: sign in through the real handler and reuse the
    // signed `set-cookie` value (cookie values carry an HMAC suffix).
    const response = await getAuth().handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ email, password: "sup3r-secret-pw!" }),
      }),
    );
    const sessionCookie = response.headers
      .getSetCookie()
      .find((entry) => entry.startsWith("better-auth.session_token="));
    expect(sessionCookie).toBeTruthy();
    const cookie = await resolveApiActor(
      requestWith({ cookie: sessionCookie?.split(";")[0] ?? "" }),
    );
    expect(cookie?.via).toBe("session");
    expect(cookie?.userId).toBe(signup.user.id);

    const apiKey = await getAuth().api.createApiKey({
      body: { userId: signup.user.id, name: "test-key", prefix: "ot_" },
    });
    expect(apiKey.key).toMatch(/^ot_/);
    expect(apiKey.start).toBeTruthy();

    const viaHeader = await resolveApiActor(requestWith({ "x-api-key": apiKey.key }));
    expect(viaHeader?.via).toBe("api-key");
    expect(viaHeader?.userId).toBe(signup.user.id);
    expect(viaHeader?.apiKeyName).toBe("test-key");

    const viaBearer = await resolveApiActor(requestWith({ authorization: `Bearer ${apiKey.key}` }));
    expect(viaBearer?.via).toBe("api-key");
    expect(viaBearer?.userId).toBe(signup.user.id);
  });

  it("returns 403 for non-admin actors on admin control-plane routes", async () => {
    const email = `nonadmin-${Date.now()}@opentrove.test`;
    const signup = await getAuth().api.signUpEmail({
      body: {
        name: "Plain User",
        email,
        password: "sup3r-secret-pw!",
        handle: `hp${Date.now().toString(36)}`,
      },
    });
    createdUserIds.push(signup.user.id);
    const signin = await getAuth().api.signInEmail({
      body: { email, password: "sup3r-secret-pw!" },
    });

    const request = new NextRequest("http://localhost:3000/api/v1/admin/overview", {
      headers: { authorization: `Bearer ${signin.token}` },
    });
    const response = await adminOverviewGet(request);
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("FORBIDDEN");
  });

  it("blocks banned actors from posting listings (403)", async () => {
    const email = `banned-${Date.now()}@opentrove.test`;
    const handle = `hb${Date.now().toString(36)}`;
    const signup = await getAuth().api.signUpEmail({
      body: { name: "Banned Test", email, password: "sup3r-secret-pw!", handle },
    });
    createdUserIds.push(signup.user.id);
    const signin = await getAuth().api.signInEmail({
      body: { email, password: "sup3r-secret-pw!" },
    });
    await getDb()
      .update(userTable)
      .set({ banned: true, banReason: "test ban" })
      .where(eq(userTable.id, signup.user.id));

    const categoryId = seedUuid("category:electronics");
    const request = new NextRequest("http://localhost:3000/api/v1/listings", {
      method: "POST",
      headers: {
        authorization: `Bearer ${signin.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        title: "Test MacBook Pro listing",
        description: "A perfectly legitimate description for a test listing.",
        priceCents: 129900,
        categoryId,
        condition: "like_new",
        attributes: { brand: "Apple" },
      }),
    });
    const response = await postListing(request);
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("FORBIDDEN");
  });
});
