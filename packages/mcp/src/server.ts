/**
 * The dual-role OpenTrove MCP server assembly.
 *
 * `createMcpServer` merges the built-in user (buyer/seller) and admin
 * (ops) tool sets with any MCP tools contributed by registered
 * `@opentrove/core` plugins (`instance.mcpTools`), plus the read-only
 * resource catalog, and exposes a single `handle` entry point shared by
 * every transport (stdio CLI, HTTP route, tests).
 */
import type { OpenTroveInstance } from "@opentrove/core";

import { OPENTROVE_MCP_NAME, OPENTROVE_VERSION } from "./identity";
import {
  handleMcpMessage,
  type JsonRpcResponse,
  type McpDispatcher,
  type McpMessageContext,
  type McpServerInfo,
} from "./protocol";
import { buildResources, McpResourceRouter } from "./resources";
import { buildAdminTools } from "./tools/admin";
import { buildUserTools } from "./tools/user";
import type { McpToolDefinition, McpToolRole } from "./types";

export interface CreateMcpServerOptions {
  /** The initialized OpenTrove instance (db + plugins + services). */
  instance: OpenTroveInstance;
  /** Merge plugin-contributed MCP tools (default `true`). */
  includePluginTools?: boolean;
}

export interface OpenTroveMcpServer {
  info: McpServerInfo;
  instructions: string;
  tools: McpToolDefinition[];
  resources: ReturnType<McpResourceRouter["list"]>;
  /**
   * Handles one JSON-RPC message (or batch) and returns the response(s),
   * or `null` for notifications that expect no reply.
   */
  handle(
    message: unknown,
    context: McpMessageContext,
  ): Promise<JsonRpcResponse | JsonRpcResponse[] | null>;
}

const INSTRUCTIONS = [
  "OpenTrove is a peer-to-peer classifieds marketplace (Ethiopia-first) with a",
  "dual-role MCP surface. Buyer/seller tools cover search, trust, watchlist,",
  "chat, posting, and reporting. Admin tools (only reachable with an admin or",
  "moderator API key) cover the moderation queue, risk dossiers, abuse",
  "reports, KYC badges, bans, platform KPIs, and the audit trail.",
  "All prices are in minor units (cents). Listing references accept uuid,",
  "`AD-xxxxx` public ids, or slugs.",
].join(" ");

/** Maps plugin `roles: ["user" | "admin"]` onto the tool role vocabulary. */
function pluginToolRole(roles: Array<"user" | "admin"> | undefined): McpToolRole {
  if (!roles || roles.length === 0) return "both";
  if (roles.includes("user") && roles.includes("admin")) return "both";
  return roles.includes("admin") ? "admin" : "user";
}

export function createMcpServer(options: CreateMcpServerOptions): OpenTroveMcpServer {
  const { instance, includePluginTools = true } = options;

  const tools: McpToolDefinition[] = [...buildUserTools(), ...buildAdminTools()];
  if (includePluginTools) {
    for (const pluginTool of instance.mcpTools.list()) {
      tools.push({
        name: pluginTool.name,
        title: pluginTool.name,
        description: `[plugin:${pluginTool.pluginId}] ${pluginTool.description}`,
        role: pluginToolRole(pluginTool.roles),
        // Plugin tools are role-gated; scope refinement is the plugin's job.
        scope: "",
        // Adapt the plugin context contract ({ db, role, actorId }) onto
        // the richer per-call context the server assembles.
        handler: async (input, ctx) =>
          pluginTool.handler(input, {
            db: ctx.db,
            role: ctx.actor.role === "admin" || ctx.actor.role === "moderator" ? "admin" : "user",
            actorId: ctx.actor.userId,
          }),
      });
    }
  }

  const resources = new McpResourceRouter(buildResources());

  const info: McpServerInfo = {
    name: OPENTROVE_MCP_NAME,
    title: "OpenTrove Marketplace & Ops",
    version: OPENTROVE_VERSION,
  };

  const dispatcher: McpDispatcher = {
    info,
    instructions: INSTRUCTIONS,
    tools,
    resourceList: (actorRole: string) => Promise.resolve({ resources: resources.list(actorRole) }),
    resourceRead: (uri, ctx) => resources.read(uri, ctx),
  };

  return {
    info,
    instructions: INSTRUCTIONS,
    tools,
    resources: resources.list("admin"),
    handle(message, context) {
      return handleMcpMessage(message, dispatcher, context);
    },
  };
}
