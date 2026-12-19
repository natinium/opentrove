/**
 * Shared vocabulary for the dual-role OpenTrove MCP server.
 *
 * The server is transport-agnostic: the same tool registry serves the
 * stdio CLI (`packages/mcp/src/cli.ts`) and the Streamable-HTTP style
 * JSON-RPC endpoint (`apps/web/src/app/api/mcp/route.ts`). Both
 * transports authenticate with Better Auth `ot_` API keys and resolve
 * to the same `McpActor` — structurally compatible with the REST API's
 * `ApiActor` (apps/web/src/lib/permissions.ts) without importing it.
 */
import type { OpenTroveInstance } from "@opentrove/core";
import type { OpenTroveDatabase } from "@opentrove/db";
import type { z } from "zod";

/** How the actor authenticated. Mirrors the REST API vocabulary. */
export type McpAuthVia = "api-key" | "session" | "bearer";

/** The resolved identity behind an MCP session. */
export interface McpActor {
  userId: string;
  handle: string;
  name: string;
  email: string;
  role: string;
  kycStatus: string;
  trustScore: number;
  banned: boolean;
  banReason: string | null;
  banExpires: Date | null;
  via: McpAuthVia;
  /** Present only for API-key actors. */
  apiKeyId?: string;
  apiKeyName?: string | null;
  /** `null` means an unrestricted key. */
  apiKeyPermissions?: Record<string, string[]> | null;
  /** `resource:action` permission check — mirrors the REST API scoping. */
  hasPermission: (permission: string) => boolean;
}

/** Per-call execution context handed to tool handlers. */
export interface McpToolCallContext {
  db: OpenTroveDatabase;
  /** The OpenTrove instance (plugin pipeline + domain services). */
  instance: OpenTroveInstance;
  actor: McpActor;
}

/** Which actors a built-in tool serves. */
export type McpToolRole = "user" | "admin" | "both";

/**
 * A registered MCP tool. `scope` is the API-key permission checked at
 * call time (empty string = any authenticated actor); built-in scopes
 * come from `MCP_ROLE_SCOPES` vocabulary. Plugin-contributed tools
 * (from `instance.mcpTools`) validate input inside their handlers, so
 * `inputSchema` is optional for them.
 *
 * `handler` is declared with method syntax so concretely-typed tools
 * (schema-inferred inputs) stay assignable to the erasure
 * `McpToolDefinition<z.ZodType>` used by the registry.
 */
export interface McpToolDefinition<TSchema extends z.ZodType = z.ZodType> {
  name: string;
  title: string;
  description: string;
  role: McpToolRole;
  /** API-key scope; empty string means "any authenticated actor". */
  scope: string;
  inputSchema?: TSchema;
  handler(input: z.output<TSchema>, ctx: McpToolCallContext): Promise<unknown>;
}

/**
 * Identity helper that infers the handler input type from the Zod
 * schema (use instead of annotating variables as `McpToolDefinition`,
 * which erases the input type to `unknown`).
 */
export function defineTool<TSchema extends z.ZodType>(
  tool: McpToolDefinition<TSchema>,
): McpToolDefinition<TSchema> {
  return tool;
}

/** A registered MCP resource (static URI or `scheme://path/{param}` template). */
export interface McpResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: "application/json";
  role: McpToolRole;
  /** Returns the JSON-serializable payload for a matched URI. */
  read: (uri: string, params: Record<string, string>, ctx: McpToolCallContext) => Promise<unknown>;
}

/** True when the actor may see/call a `user`/`admin`/`both` surface. Admins keep their user capabilities. */
export function roleAllows(toolRole: McpToolRole, actorRole: string): boolean {
  const isStaff = actorRole === "admin" || actorRole === "moderator";
  if (toolRole === "both") return true;
  if (toolRole === "user") return true;
  return isStaff;
}
