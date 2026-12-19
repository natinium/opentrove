/**
 * Standard JSON envelope for every `/api/v1/*` response:
 * success → `{ "data": …, "meta"?: … }`
 * failure → `{ "error": { "code", "message", "details"? } }`
 */
import { OpenTroveError, type OpenTroveErrorCode } from "@opentrove/core";
import { NextResponse } from "next/server";
import { z } from "zod";

export interface ApiMeta {
  total?: number;
  nextCursor?: string | null;
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

/** 2xx with the standard data envelope. */
export function ok<T>(data: T, meta?: ApiMeta, status = 200): NextResponse {
  return NextResponse.json(meta === undefined ? { data } : { data, meta }, { status });
}

/** 201 for created resources. */
export function created<T>(data: T, meta?: ApiMeta): NextResponse {
  return ok(data, meta, 201);
}

export type ApiErrorCode =
  OpenTroveErrorCode | "BAD_REQUEST" | "UNPROCESSABLE" | "CONFLICT" | "STORAGE_NOT_CONFIGURED";

const CODE_TO_HTTP: Record<ApiErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  RATE_LIMITED: 429,
  PLUGIN_REJECTED: 422,
  BAD_REQUEST: 400,
  UNPROCESSABLE: 422,
  CONFLICT: 409,
  STORAGE_NOT_CONFIGURED: 503,
};

/** Error envelope with an OpenTrove-style code. */
export function fail(
  code: ApiErrorCode,
  message: string,
  details?: unknown,
  status?: number,
): NextResponse {
  return NextResponse.json(
    { error: { code, message, ...(details !== undefined ? { details } : {}) } },
    { status: status ?? CODE_TO_HTTP[code] },
  );
}

/** Maps thrown values from route handlers onto the envelope. */
export function errorResponse(error: unknown): NextResponse {
  if (error instanceof OpenTroveError) {
    const code = error.code as ApiErrorCode;
    return fail(code, error.message.replace(/^\[[A-Z_]+\]\s*/, ""), error.details, error.status);
  }
  if (error instanceof z.ZodError) {
    return fail("VALIDATION_ERROR", "Request payload failed validation", {
      issues: z.treeifyError(error),
    });
  }
  console.error("[api/v1] unhandled error:", error);
  return fail("BAD_REQUEST", "Internal server error", undefined, 500);
}
