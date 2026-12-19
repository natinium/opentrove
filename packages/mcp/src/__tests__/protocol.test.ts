import type { OpenTroveInstance } from "@opentrove/core";
import { describe, expect, it } from "vitest";

import {
  createMcpServer,
  handleMcpMessage,
  MCP_ROLE_SCOPES,
  type McpActor,
  type McpMessageContext,
  OPENTROVE_MCP_NAME,
  OPENTROVE_MCP_PROTOCOL_VERSION,
  toolTextResult,
} from "../index";

/** Minimal stub instance — protocol tests never touch the database. */
function stubInstance(
  pluginTools: Array<{
    name: string;
    description: string;
    roles?: Array<"user" | "admin">;
    handler: (input: unknown, ctx: unknown) => Promise<unknown>;
  }> = [],
): OpenTroveInstance {
  return {
    mcpTools: {
      list: () => pluginTools,
      get: (name: string) => pluginTools.find((t) => t.name === name),
    },
    services: {},
  } as unknown as OpenTroveInstance;
}

function makeActor(overrides: Partial<McpActor> = {}): McpActor {
  return {
    userId: "user-1",
    handle: "elena",
    name: "Elena Vance",
    email: "elena@opentrove.test",
    role: "user",
    kycStatus: "verified",
    trustScore: 90,
    banned: false,
    banReason: null,
    banExpires: null,
    via: "api-key",
    apiKeyId: "key-1",
    apiKeyName: "test",
    apiKeyPermissions: null,
    hasPermission: () => true,
    ...overrides,
  };
}

function context(actor: McpActor, instance: OpenTroveInstance): McpMessageContext {
  return {
    actor,
    instance,
    db: {} as McpMessageContext["db"],
  };
}

function scopedActor(scopes: Record<string, string[]>): McpActor {
  return makeActor({
    apiKeyPermissions: scopes,
    hasPermission: (permission: string) => {
      const separatorIndex = permission.indexOf(":");
      if (separatorIndex <= 0) return false;
      const allowed = scopes[permission.slice(0, separatorIndex)] ?? scopes["*"];
      return Boolean(
        allowed?.includes(permission.slice(separatorIndex + 1)) || allowed?.includes("*"),
      );
    },
  });
}

const initializeRequest = { jsonrpc: "2.0", id: 1, method: "initialize", params: {} } as const;

describe("MCP protocol layer", () => {
  it("completes the initialize handshake with server identity", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const response = (await server.handle(
      initializeRequest,
      context(makeActor(), stubInstance()),
    )) as {
      id: number;
      result: Record<string, unknown>;
    };
    expect(response.id).toBe(1);
    expect(response.result.protocolVersion).toBe(OPENTROVE_MCP_PROTOCOL_VERSION);
    expect((response.result.serverInfo as Record<string, unknown>).name).toBe(OPENTROVE_MCP_NAME);
    expect(response.result.capabilities).toHaveProperty("tools");
    expect(response.result.capabilities).toHaveProperty("resources");
  });

  it("echoes a supported legacy protocol version", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 7, method: "initialize", params: { protocolVersion: "2024-11-05" } },
      context(makeActor(), stubInstance()),
    )) as { result: { protocolVersion: string } };
    expect(response.result.protocolVersion).toBe("2024-11-05");
  });

  it("answers notifications with null and ping with an empty result", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const ctx = context(makeActor(), stubInstance());
    expect(
      await server.handle({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx),
    ).toBeNull();
    expect(await server.handle({ jsonrpc: "2.0", id: 2, method: "ping" }, ctx)).toEqual({
      jsonrpc: "2.0",
      id: 2,
      result: {},
    });
  });

  it("rejects unknown methods with -32601 and malformed requests with -32600", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const ctx = context(makeActor(), stubInstance());
    const unknown = (await server.handle(
      { jsonrpc: "2.0", id: 3, method: "prompts/list" },
      ctx,
    )) as {
      error?: { code: number };
    };
    expect(unknown.error?.code).toBe(-32601);
    const malformed = (await server.handle({ method: "nope" }, ctx)) as {
      error?: { code: number };
    };
    expect(malformed.error?.code).toBe(-32600);
  });

  it("handles JSON-RPC batches and all-notification batches", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const ctx = context(makeActor(), stubInstance());
    const batch = (await server.handle(
      [
        { jsonrpc: "2.0", id: 1, method: "ping" },
        { jsonrpc: "2.0", id: 2, method: "ping" },
        { jsonrpc: "2.0", method: "notifications/initialized" },
      ],
      ctx,
    )) as Array<{ id: number }>;
    expect(batch).toHaveLength(2);
    expect(batch.map((entry) => entry.id)).toEqual([1, 2]);
    expect(
      await server.handle([{ jsonrpc: "2.0", method: "notifications/initialized" }], ctx),
    ).toBeNull();
  });

  it("filters tools/list by role: user keys never see admin tools", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 4, method: "tools/list", params: {} },
      context(makeActor(), stubInstance()),
    )) as { result: { tools: Array<{ name: string }> } };
    const names = response.result.tools.map((tool) => tool.name);
    expect(names).toContain("search_listings");
    expect(names).toContain("send_message");
    expect(names).not.toContain("decide_listing");
    expect(names).not.toContain("platform_overview");
  });

  it("shows the full dual-role inventory to admins", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const admin = makeActor({ role: "admin" });
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 5, method: "tools/list", params: {} },
      context(admin, stubInstance()),
    )) as { result: { tools: Array<{ name: string }> } };
    const names = response.result.tools.map((tool) => tool.name);
    expect(MCP_ROLE_SCOPES.admin.length).toBeGreaterThan(0);
    expect(names).toContain("list_moderation_queue");
    expect(names).toContain("set_kyc_status");
    expect(names).toContain("search_listings");
  });

  it("filters tools/list by API-key scopes", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const actor = scopedActor({ listings: ["search"] });
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 6, method: "tools/list", params: {} },
      context(actor, stubInstance()),
    )) as { result: { tools: Array<{ name: string }> } };
    const names = response.result.tools.map((tool) => tool.name);
    expect(names).toContain("search_listings");
    expect(names).toContain("whoami");
    expect(names).not.toContain("send_message");
    expect(names).not.toContain("save_listing");
  });

  it("denies admin tools to user actors with an in-band error result", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const response = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 8,
        method: "tools/call",
        params: { name: "platform_overview", arguments: {} },
      },
      context(makeActor(), stubInstance()),
    )) as { result: { isError?: boolean; content: Array<{ text: string }> } };
    expect(response.result.isError).toBe(true);
    expect(response.result.content[0]?.text).toContain("FORBIDDEN");
  });

  it("denies scoped keys beyond their grant with an in-band error result", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const actor = scopedActor({ listings: ["search"] });
    const response = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 9,
        method: "tools/call",
        params: { name: "save_listing", arguments: { listing: "AD-1234" } },
      },
      context(actor, stubInstance()),
    )) as { result: { isError?: boolean; content: Array<{ text: string }> } };
    expect(response.result.isError).toBe(true);
    expect(response.result.content[0]?.text).toContain("saved-items:manage");
  });

  it("validates tool arguments with the Zod schema", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const response = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: { name: "search_listings", arguments: { limit: 500 } },
      },
      context(makeActor(), stubInstance()),
    )) as { result: { isError?: boolean; content: Array<{ text: string }> } };
    expect(response.result.isError).toBe(true);
    expect(response.result.content[0]?.text).toContain("VALIDATION_ERROR");
  });

  it("fails unknown tools with a -32602 protocol error", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 11, method: "tools/call", params: { name: "not_a_tool" } },
      context(makeActor(), stubInstance()),
    )) as { error?: { code: number } };
    expect(response.error?.code).toBe(-32602);
  });

  it("blocks banned actors before handlers run", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const banned = makeActor({ banned: true, banReason: "fraud" });
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 12, method: "tools/call", params: { name: "whoami", arguments: {} } },
      context(banned, stubInstance()),
    )) as { result: { isError?: boolean; content: Array<{ text: string }> } };
    expect(response.result.isError).toBe(true);
    expect(response.result.content[0]?.text).toContain("banned");
  });

  it("merges plugin-contributed MCP tools with role gating", async () => {
    const instance = stubInstance([
      {
        name: "plugin_ping",
        description: "Echo test from a plugin",
        roles: ["admin"],
        handler: async (input) => ({ pong: input }),
      },
    ]);
    const server = createMcpServer({ instance, includePluginTools: true });
    const user = makeActor({ role: "user" });
    const admin = makeActor({ role: "admin" });

    const userTools = (await server.handle(
      { jsonrpc: "2.0", id: 13, method: "tools/list", params: {} },
      context(user, instance),
    )) as { result: { tools: Array<{ name: string }> } };
    expect(userTools.result.tools.map((tool) => tool.name)).not.toContain("plugin_ping");

    const adminTools = (await server.handle(
      { jsonrpc: "2.0", id: 14, method: "tools/list", params: {} },
      context(admin, instance),
    )) as { result: { tools: Array<{ name: string }> } };
    expect(adminTools.result.tools.map((tool) => tool.name)).toContain("plugin_ping");

    const call = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 15,
        method: "tools/call",
        params: { name: "plugin_ping", arguments: { hello: "opentrove" } },
      },
      context(admin, instance),
    )) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(call.result.content[0]?.text ?? "{}")).toEqual({
      pong: { hello: "opentrove" },
    });
  });

  it("excludes plugin tools when includePluginTools is false", async () => {
    const instance = stubInstance([
      { name: "plugin_ping", description: "Echo", handler: async () => ({}) },
    ]);
    const server = createMcpServer({ instance, includePluginTools: false });
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 16, method: "tools/list", params: {} },
      context(makeActor(), instance),
    )) as { result: { tools: Array<{ name: string }> } };
    expect(response.result.tools.map((tool) => tool.name)).not.toContain("plugin_ping");
  });

  it("filters resources/list by role and rejects admin resources for users", async () => {
    const server = createMcpServer({ instance: stubInstance() });
    const user = makeActor({ role: "user" });
    const admin = makeActor({ role: "admin" });

    const userResources = (await server.handle(
      { jsonrpc: "2.0", id: 17, method: "resources/list", params: {} },
      context(user, stubInstance()),
    )) as { result: { resources: Array<{ uri: string }> } };
    const userUris = userResources.result.resources.map((resource) => resource.uri);
    expect(userUris).toContain("opentrove://status");
    expect(userUris).not.toContain("opentrove://admin/reports");

    const adminResources = (await server.handle(
      { jsonrpc: "2.0", id: 18, method: "resources/list", params: {} },
      context(admin, stubInstance()),
    )) as { result: { resources: Array<{ uri: string }> } };
    expect(adminResources.result.resources.map((resource) => resource.uri)).toContain(
      "opentrove://admin/reports",
    );
  });

  it("exposes the shared toolTextResult shape", () => {
    const ok = toolTextResult("all good");
    expect(ok).toEqual({ content: [{ type: "text", text: "all good" }] });
    const failed = toolTextResult("boom", true);
    expect(failed).toHaveProperty("isError", true);
  });

  it("routes raw messages through handleMcpMessage identically to server.handle", async () => {
    const dispatcherServer = createMcpServer({ instance: stubInstance() });
    const response = (await handleMcpMessage(
      { jsonrpc: "2.0", id: 19, method: "initialize", params: {} },
      {
        info: dispatcherServer.info,
        instructions: dispatcherServer.instructions,
        tools: dispatcherServer.tools as never,
        resourceList: () => Promise.resolve({ resources: [] }),
        resourceRead: async () => ({ contents: [] }),
      },
      context(makeActor(), stubInstance()),
    )) as { result: { serverInfo: { name: string } } };
    expect(response.result.serverInfo.name).toBe(OPENTROVE_MCP_NAME);
  });
});
