/**
 * `/api/v1/plugins/[...slug]`
 *
 * All-methods dispatcher over the OpenTrove plugin endpoint registry.
 * Path shape: `/api/v1/plugins/<pluginId>/<sub-path...>` — the first slug
 * segment selects the plugin, the rest (joined with "/") is the endpoint
 * path. GET, POST, PUT, PATCH, and DELETE all run the same handler:
 *
 * 1. resolve the actor (any authenticated user) and map the staff roles
 *    (admin | moderator) onto the plugin role "admin",
 * 2. look the endpoint up in `opentrove.endpoints.list()` by
 *    method + path (404 when unregistered),
 * 3. invoke it with the parsed JSON body (when a `application/json`
 *    body is present), and
 * 4. return the plugin result through the standard envelope, keeping
 *    the plugin's own status code.
 */
import { OpenTroveError } from "@opentrove/core";
import { ok } from "@/lib/api/response";
import type { ApiRouteContext } from "@/lib/api/route";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

async function dispatch(ctx: ApiRouteContext<unknown, unknown>) {
  const actor = ctx.actor;
  if (!actor) throw OpenTroveError.unauthorized();

  const segments = (ctx.params.slug ?? "").split("/").filter((segment) => segment.length > 0);
  const pluginId = segments[0];
  const subPath = segments.slice(1).join("/");
  if (!pluginId || !subPath) {
    throw OpenTroveError.notFound(
      "Expected /api/v1/plugins/<pluginId>/<sub-path...> with at least one sub-path segment",
    );
  }
  const path = `/${subPath}`;

  const registered = ctx.opentrove.endpoints
    .list()
    .find(
      (endpoint) =>
        endpoint.pluginId === pluginId &&
        endpoint.method === ctx.request.method &&
        endpoint.path === path,
    );
  if (!registered) {
    throw OpenTroveError.notFound(
      `No plugin endpoint for ${ctx.request.method} /api/v1/plugins/${pluginId}${path}`,
    );
  }

  let body: unknown;
  if (ctx.request.method !== "GET" && ctx.request.method !== "HEAD") {
    const contentType = ctx.request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        body = await ctx.request.json();
      } catch {
        body = undefined;
      }
    }
  }

  const result = await ctx.opentrove.endpoints.invoke(pluginId, ctx.request.method, path, {
    // Plugin endpoints speak a two-role vocabulary.
    role: actor.role === "admin" || actor.role === "moderator" ? "admin" : "user",
    actorId: actor.userId,
    body,
    params: {},
    query: {},
  });
  return ok(result.json, undefined, result.status);
}

export const GET = apiRoute({ auth: "required" }, dispatch);
export const POST = apiRoute({ auth: "required" }, dispatch);
export const PUT = apiRoute({ auth: "required" }, dispatch);
export const PATCH = apiRoute({ auth: "required" }, dispatch);
export const DELETE = apiRoute({ auth: "required" }, dispatch);
