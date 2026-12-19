/**
 * Transport-agnostic MCP protocol layer: JSON-RPC 2.0 message handling
 * for the OpenTrove MCP server.
 *
 * Both the stdio CLI and the Next.js HTTP route feed raw JSON-RPC
 * messages through `handleMcpMessage` and serialize whatever comes
 * back (a response object, an array for batches, or `null` for
 * notifications). Protocol version negotiation follows the MCP spec:
 * echo the client's version when supported, otherwise answer with the
 * server's latest.
 */
import { z } from "zod";

import { OPENTROVE_MCP_NAME, OPENTROVE_MCP_PROTOCOL_VERSION, OPENTROVE_VERSION } from "./identity";
import {
  type McpActor,
  type McpToolCallContext,
  type McpToolDefinition,
  roleAllows,
} from "./types";

/** Protocol versions this server understands. */
export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: unknown;
}

export interface JsonRpcErrorShape {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: JsonRpcErrorShape;
}

export interface McpServerInfo {
  name: string;
  title: string;
  version: string;
}

/** Everything `handleMcpMessage` needs beyond the message itself. */
export interface McpMessageContext {
  actor: McpActor;
  db: McpToolCallContext["db"];
  instance: McpToolCallContext["instance"];
}

/** Surface the dispatcher needs from the assembled server. */
export interface McpDispatcher {
  info: McpServerInfo;
  instructions: string;
  tools: readonly McpToolDefinition[];
  resourceList: (actorRole: string) => Promise<unknown>;
  resourceRead: (uri: string, ctx: McpToolCallContext) => Promise<unknown>;
}

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL_ERROR = -32603;

function jsonRpcResult(id: JsonRpcResponse["id"], result: unknown): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(
  id: JsonRpcResponse["id"],
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data !== undefined ? { data } : {}) } };
}

/** A tool execution result in MCP `tools/call` shape. */
export function toolTextResult(text: string, isError = false): Record<string, unknown> {
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}

function serializeError(error: unknown): string {
  if (error instanceof Error) {
    const scoped = error as Error & { code?: string };
    return scoped.code ? `${scoped.code}: ${scoped.message}` : scoped.message;
  }
  return String(error);
}

/** Permission gate: empty scope = any authenticated actor. */
function scopeAllows(tool: McpToolDefinition, actor: McpActor): boolean {
  if (!tool.scope) return true;
  return actor.hasPermission(tool.scope);
}

function visibleTools(tools: readonly McpToolDefinition[], actor: McpActor): McpToolDefinition[] {
  return tools.filter((tool) => roleAllows(tool.role, actor.role) && scopeAllows(tool, actor));
}

/** Converts a Zod v4 input schema into the JSON Schema MCP advertises. */
function toolToJsonSchema(tool: McpToolDefinition): Record<string, unknown> {
  let schema: Record<string, unknown> = { type: "object", properties: {} };
  if (tool.inputSchema) {
    try {
      schema = z.toJSONSchema(tool.inputSchema, { io: "input" }) as Record<string, unknown>;
    } catch {
      schema = { type: "object", properties: {} };
    }
  }
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: schema,
  };
}

function isRequest(message: unknown): message is JsonRpcRequest {
  return (
    typeof message === "object" &&
    message !== null &&
    !Array.isArray(message) &&
    (message as JsonRpcRequest).jsonrpc === "2.0" &&
    typeof (message as JsonRpcRequest).method === "string"
  );
}

/**
 * Handles one JSON-RPC message (or batch). Returns the response
 * object/array, or `null` when the message was a notification that
 * expects no reply.
 */
export async function handleMcpMessage(
  message: unknown,
  dispatcher: McpDispatcher,
  context: McpMessageContext,
): Promise<JsonRpcResponse | JsonRpcResponse[] | null> {
  if (Array.isArray(message)) {
    const responses: JsonRpcResponse[] = [];
    for (const entry of message) {
      const response = await handleMcpMessage(entry, dispatcher, context);
      if (response !== null) responses.push(response as JsonRpcResponse);
    }
    return responses.length > 0 ? responses : null;
  }
  if (!isRequest(message)) {
    return jsonRpcError(null, INVALID_REQUEST, "Not a JSON-RPC 2.0 request");
  }

  const { id = null, method, params = {} } = message;
  const hasId = message.id !== undefined && message.id !== null;

  try {
    switch (method) {
      case "initialize": {
        const requested = (params as { protocolVersion?: string }).protocolVersion ?? "";
        const version = (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
          ? requested
          : OPENTROVE_MCP_PROTOCOL_VERSION;
        return jsonRpcResult(id, {
          protocolVersion: version,
          capabilities: { tools: {}, resources: {} },
          serverInfo: dispatcher.info,
          instructions: dispatcher.instructions,
        });
      }
      case "notifications/initialized":
      case "notifications/cancelled":
      case "notifications/roots/list_changed":
        return hasId ? jsonRpcResult(id, {}) : null;
      case "ping":
        return jsonRpcResult(id, {});
      case "tools/list": {
        return jsonRpcResult(id, {
          tools: visibleTools(dispatcher.tools, context.actor).map(toolToJsonSchema),
        });
      }
      case "tools/call": {
        return await handleToolCall(id, params, dispatcher, context);
      }
      case "resources/list":
        return jsonRpcResult(id, await dispatcher.resourceList(context.actor.role));
      case "resources/read": {
        const uri = (params as { uri?: string }).uri ?? "";
        return jsonRpcResult(
          id,
          await dispatcher.resourceRead(uri, {
            db: context.db,
            instance: context.instance,
            actor: context.actor,
          }),
        );
      }
      default:
        return jsonRpcError(id, METHOD_NOT_FOUND, `Method not found: ${method}`);
    }
  } catch (error) {
    return jsonRpcError(id, INTERNAL_ERROR, serializeError(error));
  }
}

async function handleToolCall(
  id: JsonRpcResponse["id"],
  params: unknown,
  dispatcher: McpDispatcher,
  context: McpMessageContext,
): Promise<JsonRpcResponse> {
  const shape = (params ?? {}) as { name?: unknown; arguments?: unknown };
  const name = typeof shape.name === "string" ? shape.name : "";
  if (!name) {
    return jsonRpcError(id, INVALID_PARAMS, "tools/call requires a tool name");
  }
  const tool = dispatcher.tools.find((entry) => entry.name === name);
  if (!tool) {
    return jsonRpcError(id, INVALID_PARAMS, `Unknown tool: ${name}`);
  }
  const callContext: McpToolCallContext = {
    db: context.db,
    instance: context.instance,
    actor: context.actor,
  };

  if (!roleAllows(tool.role, context.actor.role)) {
    return jsonRpcResult(
      id,
      toolTextResult(
        `FORBIDDEN: tool "${name}" requires the ${tool.role} role (your key resolves to "${context.actor.role}")`,
        true,
      ),
    );
  }
  if (!scopeAllows(tool, context.actor)) {
    return jsonRpcResult(
      id,
      toolTextResult(`FORBIDDEN: API key lacks the "${tool.scope}" scope`, true),
    );
  }
  if (context.actor.banned) {
    const expired =
      context.actor.banExpires !== null && context.actor.banExpires.getTime() <= Date.now();
    if (!expired) {
      return jsonRpcResult(
        id,
        toolTextResult(
          `FORBIDDEN: account is banned${context.actor.banReason ? ` (${context.actor.banReason})` : ""}`,
          true,
        ),
      );
    }
  }

  let input: unknown = shape.arguments ?? {};
  if (tool.inputSchema) {
    const parsed = tool.inputSchema.safeParse(input);
    if (!parsed.success) {
      return jsonRpcResult(
        id,
        toolTextResult(`VALIDATION_ERROR: ${JSON.stringify(parsed.error.issues)}`, true),
      );
    }
    input = parsed.data;
  }

  try {
    const result = await tool.handler(input, callContext);
    return jsonRpcResult(id, toolTextResult(JSON.stringify(result, null, 2)));
  } catch (error) {
    return jsonRpcResult(id, toolTextResult(serializeError(error), true));
  }
}

export { INTERNAL_ERROR, INVALID_PARAMS, INVALID_REQUEST, METHOD_NOT_FOUND, PARSE_ERROR };

export const SERVER_INFO: McpServerInfo = {
  name: OPENTROVE_MCP_NAME,
  title: "OpenTrove Marketplace & Ops",
  version: OPENTROVE_VERSION,
};
