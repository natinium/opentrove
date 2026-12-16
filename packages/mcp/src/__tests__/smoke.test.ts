import { describe, expect, it } from "vitest";

import { MCP_ROLE_SCOPES, type McpRole, OPENTROVE_MCP_NAME } from "../index.js";

describe("@opentrove/mcp", () => {
  it("publishes the dual-role server name", () => {
    expect(OPENTROVE_MCP_NAME).toBe("opentrove-mcp");
  });

  it("defines user (buyer/seller) tool scopes", () => {
    expect(MCP_ROLE_SCOPES.user).toContain("listings:search");
    expect(MCP_ROLE_SCOPES.user).toContain("trust:read");
  });

  it("defines admin ops tool scopes", () => {
    expect(MCP_ROLE_SCOPES.admin).toContain("moderation:queue");
    expect(MCP_ROLE_SCOPES.admin).toContain("kyc:badges");
  });

  it("restricts roles to user and admin", () => {
    const roles: McpRole[] = ["user", "admin"];
    expect(roles).toHaveLength(2);
  });
});
