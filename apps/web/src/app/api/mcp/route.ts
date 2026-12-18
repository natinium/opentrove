/**
 * `/api/mcp` — the Streamable-HTTP transport for the dual-role
 * `opentrove-mcp` server.
 *
 * POST  — JSON-RPC 2.0 endpoint (single message or batch). Authenticated
 *         with `x-api-key: ot_…`, `Authorization: Bearer ot_…` (API keys
 *         minted in Settings), or a Better Auth session — the same actor
 *         resolution as `/api/v1/*`. Tool and resource role/scope gates
 *         are enforced inside the MCP layer (`@opentrove/mcp`).
 * GET   — server metadata for humans and connection cards; SSE stream
 *         requests are answered 405 (stateless server, no subscriptions).
 *
 * Every response is a plain JSON document (no SSE), which the Streamable
 * HTTP transport accepts for non-streaming servers.
 */

import { getDb } from "@opentrove/db";

import { createMcpServer, type OpenTroveMcpServer, PARSE_ERROR } from "@opentrove/mcp";
import { type NextRequest, NextResponse } from "next/server";

import { getOpenTrove } from "@/lib/opentrove";
import { rateLimit, resolveApiActor } from "@/lib/permissions";

type McpGlobal = typeof globalThis & { __opentroveMcpServer?: OpenTroveMcpServer };
const globalForMcp = globalThis as McpGlobal;

/** Cached MCP server (built-in dual-role tools + plugin contributions). */
function getMcpServer(): OpenTroveMcpServer {
  if (!globalForMcp.__opentroveMcpServer) {
    globalForMcp.__opentroveMcpServer = createMcpServer({ instance: getOpenTrove() });
  }
  return globalForMcp.__opentroveMcpServer;
}

function jsonRpcErrorBody(code: number, message: string, id: null | string | number = null) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

const MCP_RATE_LIMIT = { limit: 120, windowMs: 60_000 };

export async function POST(request: NextRequest): Promise<NextResponse> {
  const actor = await resolveApiActor(request);
  if (!actor) {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHORIZED",
          message: "Provide an OpenTrove API key (x-api-key or Bearer ot_...)",
        },
      },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="opentrove-mcp"' } },
    );
  }
  try {
    await rateLimit(`POST:/api/mcp:${actor.via}:${actor.userId}`, MCP_RATE_LIMIT);
  } catch {
    return NextResponse.json(jsonRpcErrorBody(-32603, "Rate limit exceeded, slow down"), {
      status: 429,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(jsonRpcErrorBody(PARSE_ERROR, "Request body must be valid JSON"), {
      status: 400,
    });
  }

  const server = getMcpServer();
  const response = await server.handle(body, {
    actor,
    db: getDb(),
    instance: getOpenTrove(),
  });

  // Notifications (and empty batches) expect no body.
  if (response === null) {
    return new NextResponse(null, { status: 202 });
  }
  return NextResponse.json(response);
}

export async function GET(): Promise<NextResponse> {
  const server = getMcpServer();
  return NextResponse.json({
    server: server.info,
    transport: "streamable-http",
    protocolVersions: ["2025-06-18", "2025-03-26", "2024-11-05"],
    auth: "x-api-key: ot_... (Settings → Developer & MCP API Keys)",
    usage: {
      POST: "JSON-RPC 2.0 messages: initialize, tools/list, tools/call, resources/list, resources/read, ping",
      GET: "this metadata document",
    },
  });
}

export async function HEAD(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204 });
}
