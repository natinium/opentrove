/**
 * @opentrove/mcp
 *
 * Phase 1 surface: server identity and role-scope vocabulary for the
 * dual-role MCP server (regular Buyers/Sellers + Admin Ops). Tool
 * implementations arrive in Phase 6.
 */

/** Published name of the opentrove MCP server. */
export const OPENTROVE_MCP_NAME = "opentrove-mcp" as const;

/** Roles a single MCP session can act as. */
export type McpRole = "user" | "admin";

/** Tool scopes exposed per role (Phase 6 expands these with real tool calls). */
export const MCP_ROLE_SCOPES = {
  user: [
    "listings:search",
    "listings:read",
    "listings:create",
    "listings:update",
    "ads:draft",
    "ads:manage",
    "trust:read",
    "chat:read",
    "chat:send",
    "saved-items:manage",
  ],
  admin: [
    "moderation:queue",
    "moderation:resolve",
    "risk:read",
    "abuse:reports",
    "kyc:badges",
    "banners:publish",
    "users:manage",
    "analytics:read",
  ],
} as const satisfies Record<McpRole, readonly string[]>;

/** Well-known MCP protocol version targeted by the server. */
export const OPENTROVE_MCP_PROTOCOL_VERSION = "2025-06-18" as const;
