/**
 * @opentrove/mcp
 *
 * The dual-role OpenTrove MCP server: buyer/seller user tools plus
 * admin ops tools, transport-agnostic over stdio (CLI) and HTTP
 * (`/api/mcp`). Authenticated with Better Auth `ot_` API keys.
 */

export {
  buildHasPermission,
  resolveMcpActorFromApiKey,
  toMcpActor,
} from "./auth";
export {
  MCP_ROLE_SCOPES,
  type McpRole,
  OPENTROVE_MCP_NAME,
  OPENTROVE_MCP_PROTOCOL_VERSION,
  OPENTROVE_VERSION,
} from "./identity";
export {
  handleMcpMessage,
  INTERNAL_ERROR,
  INVALID_PARAMS,
  INVALID_REQUEST,
  type JsonRpcErrorShape,
  type JsonRpcRequest,
  type JsonRpcResponse,
  type McpDispatcher,
  type McpMessageContext,
  type McpServerInfo,
  METHOD_NOT_FOUND,
  PARSE_ERROR,
  SERVER_INFO,
  SUPPORTED_PROTOCOL_VERSIONS,
  toolTextResult,
} from "./protocol";
export { buildResources, McpResourceRouter } from "./resources";
export { type CreateMcpServerOptions, createMcpServer, type OpenTroveMcpServer } from "./server";
export {
  buildAdminTools,
  kycStatusValues,
  moderationActionValues,
  reportStatusValues,
} from "./tools/admin";
export {
  buildUserTools,
  listingConditionValues,
  reportSeverityValues,
  resolveListing,
  searchSortValues,
} from "./tools/user";
export {
  defineTool,
  type McpActor,
  type McpAuthVia,
  type McpResourceDefinition,
  type McpToolCallContext,
  type McpToolDefinition,
  type McpToolRole,
  roleAllows,
} from "./types";
