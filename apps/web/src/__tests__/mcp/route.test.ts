// @vitest-environment node
/**
 * `/api/mcp` Streamable-HTTP transport integration tests against the
 * live Neon `dev` branch: real auth (session/API keys via Better Auth),
 * the real MCP server, and the real moderation surface. Skips cleanly
 * in CI (no DATABASE_URL).
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

for (const file of [".env.local", ".env"]) {
  const envUrl = new URL(`../../../../../${file}`, import.meta.url);
  if (existsSync(envUrl)) {
    config({ path: fileURLToPath(envUrl), override: true });
  }
}

import { defaultKeyHasher } from "@better-auth/api-key";
import { apikey, ensureDatabaseReady, getDb, user as userTable } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as mcpGet, POST as mcpPost } from "@/app/api/mcp/route";
import { getAuth } from "@/lib/auth";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];

async function provisionUser(role: "user" | "admin") {
  const email = `mcp-route-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`;
  const handle = `mr${Math.random().toString(36).slice(2, 8)}`;
  const signup = await getAuth().api.signUpEmail({
    body: { name: `MCP Route ${role}`, email, password: "sup3r-secret-pw!", handle },
  });
  createdUserIds.push(signup.user.id);
  await getDb()
    .update(userTable)
    .set({ role, kycStatus: "verified", trustScore: 90 })
    .where(eq(userTable.id, signup.user.id));
  const apiKey = await getAuth().api.createApiKey({
    body: { userId: signup.user.id, name: `route-key-${role}`, prefix: "ot_" },
  });
  return { userId: signup.user.id, key: apiKey.key as string };
}

function mcpRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  const init = {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  };
  return new NextRequest("http://localhost:3000/api/mcp", init);
}

interface JsonRpcResponseShape {
  jsonrpc: "2.0";
  id: number | string | null;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

async function post(body: unknown, headers?: Record<string, string>) {
  const response = await mcpPost(mcpRequest(body, headers));
  if (response.status === 202 || response.status === 204) {
    return { status: response.status, body: null as JsonRpcResponseShape | null };
  }
  return {
    status: response.status,
    body: (await response.json()) as JsonRpcResponseShape,
  };
}

integration("MCP HTTP transport (live dev branch)", () => {
  let userKey = "";
  let adminKey = "";

  beforeAll(async () => {
    await ensureDatabaseReady();
    const user = await provisionUser("user");
    const admin = await provisionUser("admin");
    userKey = user.key;
    adminKey = admin.key;
  }, 90_000);

  afterAll(async () => {
    if (createdUserIds.length === 0) return;
    const db = getDb();
    for (const id of createdUserIds) {
      await db
        .delete(userTable)
        .where(eq(userTable.id, id))
        .catch(() => {});
    }
  });

  it("rejects unauthenticated POSTs with 401", async () => {
    const { status, body } = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {},
    });
    expect(status).toBe(401);
    expect(body?.error?.message).toContain("API key");
  });

  it("completes the initialize handshake and advertises opentrove-mcp", async () => {
    const { status, body } = await post(
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
      { "x-api-key": userKey },
    );
    expect(status).toBe(200);
    expect(((body?.result?.serverInfo ?? {}) as Record<string, unknown>).name).toBe(
      "opentrove-mcp",
    );
    expect(body?.result?.protocolVersion).toBe("2025-06-18");
  });

  it("lists dual-role tools with role filtering (user never sees admin tools)", async () => {
    const { status, body } = await post(
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      { "x-api-key": userKey },
    );
    expect(status).toBe(200);
    const tools = (body?.result?.tools as Array<{ name: string }>) ?? [];
    const names = tools.map((tool) => tool.name);
    expect(names).toContain("search_listings");
    expect(names).toContain("whoami");
    expect(names).toContain("get_current_announcement");
    expect(names).not.toContain("decide_listing");
    expect(names).not.toContain("platform_overview");
    for (const tool of tools) {
      expect(tool).toHaveProperty("inputSchema");
    }
  });

  it("calls whoami with the session-resolved identity", async () => {
    const { status, body } = await post(
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "whoami", arguments: {} } },
      { "x-api-key": userKey },
    );
    expect(status).toBe(200);
    const text = (body?.result?.content as Array<{ text: string }>)?.[0]?.text ?? "{}";
    const profile = JSON.parse(text) as { role: string; counts: Record<string, number> };
    expect(profile.role).toBe("user");
    expect(profile.counts).toHaveProperty("listings");
  });

  it("denies admin tools to user keys in-band", async () => {
    const { status, body } = await post(
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "list_moderation_queue", arguments: {} },
      },
      { "x-api-key": userKey },
    );
    expect(status).toBe(200);
    expect(body?.result?.isError).toBe(true);
    const text = (body?.result?.content as Array<{ text: string }>)?.[0]?.text ?? "";
    expect(text).toContain("FORBIDDEN");
  });

  it("grants admins the ops tools", async () => {
    const listResponse = await post(
      { jsonrpc: "2.0", id: 5, method: "tools/list", params: {} },
      { "x-api-key": adminKey },
    );
    const names = ((listResponse.body?.result?.tools as Array<{ name: string }>) ?? []).map(
      (tool) => tool.name,
    );
    expect(names).toContain("list_moderation_queue");
    expect(names).toContain("set_kyc_status");

    const callResponse = await post(
      {
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: { name: "platform_overview", arguments: {} },
      },
      { "x-api-key": adminKey },
    );
    expect(callResponse.status).toBe(200);
    expect(callResponse.body?.result?.isError).toBeUndefined();
    const text = (callResponse.body?.result?.content as Array<{ text: string }>)?.[0]?.text ?? "{}";
    const kpis = JSON.parse(text) as { users: { total: number } };
    expect(kpis.users.total).toBeGreaterThan(0);
  });

  it("hides admin resources from users in resources/list", async () => {
    const { status, body } = await post(
      { jsonrpc: "2.0", id: 7, method: "resources/list", params: {} },
      { "x-api-key": userKey },
    );
    expect(status).toBe(200);
    const uris = ((body?.result?.resources as Array<{ uri: string }>) ?? []).map((r) => r.uri);
    expect(uris).toContain("opentrove://status");
    expect(uris).not.toContain("opentrove://admin/reports");
  });

  it("answers notifications with 202 and no body", async () => {
    const { status, body } = await post(
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { "x-api-key": userKey },
    );
    expect(status).toBe(202);
    expect(body).toBeNull();
  });

  it("answers malformed JSON with -32700 and unknown methods with -32601", async () => {
    const parseResponse = await post("{not json", { "x-api-key": userKey });
    expect(parseResponse.status).toBe(400);
    expect(parseResponse.body?.error?.code).toBe(-32700);

    const unknownResponse = await post(
      { jsonrpc: "2.0", id: 8, method: "sampling/createMessage", params: {} },
      { "x-api-key": userKey },
    );
    expect(unknownResponse.body?.error?.code).toBe(-32601);
  });

  it("stops serving under a hammering client (defense in depth)", async () => {
    // Two limiters stack: the route's Postgres limiter (120/min -> 429)
    // and Better Auth's per-key verification budget (401 on refused
    // verification). Either response proves the endpoint does not serve
    // unbounded bursts. Calls run concurrently to complete the burst
    // inside the test window.
    let sawThrottle = false;
    for (let batch = 0; batch < 14 && !sawThrottle; batch += 1) {
      const statuses = await Promise.all(
        Array.from({ length: 10 }, (_, slot) =>
          post(
            { jsonrpc: "2.0", id: `rl-${batch}-${slot}`, method: "ping" },
            {
              "x-api-key": adminKey,
            },
          ).then(({ status }) => status),
        ),
      );
      if (statuses.some((status) => status === 429 || status === 401)) {
        sawThrottle = true;
      }
    }
    expect(sawThrottle).toBe(true);
  }, 120_000);

  it("exposes human-readable server metadata on GET", async () => {
    const response = await mcpGet();
    const payload = (await response.json()) as { server: { name: string }; transport: string };
    expect(payload.server.name).toBe("opentrove-mcp");
    expect(payload.transport).toBe("streamable-http");
  });
});

// Direct-inserted key path: hash identical to Better Auth's storage.
integration("MCP HTTP transport accepts locally hashed keys", () => {
  it("resolves a directly hashed apikey row the same as minted keys", async () => {
    await ensureDatabaseReady();
    const [row] = await getDb()
      .insert(userTable)
      .values({
        name: "MCP Hashed Key",
        email: `mcp-hash-${Date.now()}@opentrove.test`,
        handle: `mh${Math.random().toString(36).slice(2, 8)}`,
        role: "user",
        kycStatus: "verified",
        trustScore: 88,
      })
      .returning();
    if (!row) throw new Error("insert failed");
    const rawKey = `ot_mcp_hash_${Date.now()}`;
    await getDb()
      .insert(apikey)
      .values({
        name: "hashed-key",
        start: rawKey.slice(0, 8),
        prefix: "ot_",
        key: await defaultKeyHasher(rawKey),
        referenceId: row.id,
        permissions: null,
      });

    const { status, body } = await post(
      { jsonrpc: "2.0", id: 99, method: "tools/call", params: { name: "whoami", arguments: {} } },
      { "x-api-key": rawKey },
    );
    expect(status).toBe(200);
    expect(body?.result?.isError).toBeUndefined();
    await getDb()
      .delete(userTable)
      .where(eq(userTable.id, row.id))
      .catch(() => {});
  }, 60_000);
});
