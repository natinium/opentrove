/**
 * Route wrapper for `/api/v1/*`: authentication, permission scoping for
 * API keys, ban enforcement on mutations, Zod v4 validation of bodies and
 * query strings, Postgres-backed rate limiting, and uniform error mapping
 * onto the standard envelope.
 */
import type { OpenTroveInstance } from "@opentrove/core";
import { OpenTroveError } from "@opentrove/core";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { getOpenTrove } from "../opentrove";
import {
  type ApiActor,
  assertNotBanned,
  rateLimit,
  requireActor,
  requireAdmin,
  resolveApiActor,
} from "../permissions";
import { errorResponse } from "./response";

export type AuthMode = "none" | "optional" | "required" | "admin";

export interface ApiRouteContext<TBody, TQuery> {
  request: NextRequest;
  /** Route params (awaited, string-only). */
  params: Record<string, string>;
  /** Parsed JSON body (`undefined` when the endpoint takes none). */
  body: TBody;
  /** Parsed & validated query parameters. */
  query: TQuery;
  /** The resolved actor (`null` for `"none"`/anonymous `"optional"` routes). */
  actor: ApiActor | null;
  /** The OpenTrove instance (plugin pipeline + services). */
  opentrove: OpenTroveInstance;
}

export interface ApiRouteOptions<
  TBodySchema extends z.ZodType | undefined = undefined,
  TQuerySchema extends z.ZodType | undefined = undefined,
> {
  /** `none` (public), `optional`, `required`, or `admin` (admin|moderator). */
  auth?: AuthMode;
  /** Permission required from API-key actors, e.g. `"listings:create"`. */
  permission?: string;
  /** Fixed-window limiter applied per actor (or per IP when anonymous). */
  rateLimit?: { limit: number; windowMs: number };
  body?: TBodySchema;
  query?: TQuerySchema;
}

type RouteHandler<TBody, TQuery> = (
  ctx: ApiRouteContext<TBody, TQuery>,
) => Promise<NextResponse> | NextResponse;

type NextRouteArgs = { params?: Promise<Record<string, string | string[] | undefined>> };

function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return "unknown";
}

/**
 * Wraps a handler with the API v1 middleware chain. Never throws — every
 * failure surfaces as the standard error envelope.
 */
export function apiRoute<
  const TBodySchema extends z.ZodType | undefined,
  const TQuerySchema extends z.ZodType | undefined,
>(
  options: ApiRouteOptions<TBodySchema, TQuerySchema>,
  handler: RouteHandler<
    TBodySchema extends z.ZodType ? z.output<TBodySchema> : undefined,
    TQuerySchema extends z.ZodType ? z.output<TQuerySchema> : Record<string, string>
  >,
): (request: NextRequest, args?: NextRouteArgs) => Promise<NextResponse> {
  const auth = options.auth ?? "optional";

  return async function handleApiRoute(
    request: NextRequest,
    args?: NextRouteArgs,
  ): Promise<NextResponse> {
    try {
      const rawParams = args?.params ? await args.params : undefined;
      const params: Record<string, string> = {};
      for (const [key, value] of Object.entries(rawParams ?? {})) {
        params[key] = Array.isArray(value) ? (value.join("/") ?? "") : String(value ?? "");
      }

      // --- Authentication ---------------------------------------------
      let actor: ApiActor | null = null;
      if (auth !== "none") {
        actor = await resolveApiActor(request);
        if (auth === "required" || auth === "admin") {
          actor = requireActor(actor);
        }
        if (auth === "admin") {
          requireAdmin(actor);
        }
        const isMutation = request.method !== "GET" && request.method !== "HEAD";
        if (actor && isMutation) {
          assertNotBanned(actor);
        }
        if (options.permission && actor && !actor.hasPermission(options.permission)) {
          throw OpenTroveError.forbidden(`API key lacks the "${options.permission}" permission`);
        }
      }

      // --- Rate limiting ----------------------------------------------
      if (options.rateLimit) {
        const identity = actor ? `${actor.via}:${actor.userId}` : `ip:${clientIp(request)}`;
        const path = new URL(request.url).pathname;
        await rateLimit(`${request.method}:${path}:${identity}`, options.rateLimit);
      }

      // --- Validation --------------------------------------------------
      let body: unknown;
      if (options.body) {
        let rawBody: unknown;
        if (request.method !== "GET" && request.method !== "HEAD") {
          try {
            rawBody = await request.json();
          } catch {
            return NextResponse.json(
              { error: { code: "BAD_REQUEST", message: "Request body must be valid JSON" } },
              { status: 400 },
            );
          }
        }
        const parsed = options.body.safeParse(rawBody ?? {});
        if (!parsed.success) {
          return NextResponse.json(
            {
              error: {
                code: "VALIDATION_ERROR",
                message: "Request payload failed validation",
                details: { issues: parsed.error.issues },
              },
            },
            { status: 400 },
          );
        }
        body = parsed.data;
      }

      let query: unknown = {};
      if (options.query) {
        const rawQuery: Record<string, string> = {};
        for (const [key, value] of request.nextUrl.searchParams.entries()) {
          rawQuery[key] = value;
        }
        const parsed = options.query.safeParse(rawQuery);
        if (!parsed.success) {
          return NextResponse.json(
            {
              error: {
                code: "VALIDATION_ERROR",
                message: "Query parameters failed validation",
                details: { issues: parsed.error.issues },
              },
            },
            { status: 400 },
          );
        }
        query = parsed.data;
      }

      // --- Handler ------------------------------------------------------
      return await handler({
        request,
        params,
        body: body as never,
        query: query as never,
        actor,
        opentrove: getOpenTrove(),
      });
    } catch (error) {
      return errorResponse(error);
    }
  };
}
