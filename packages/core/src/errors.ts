/**
 * Typed domain error for the OpenTrove plugin engine. Every code maps to a
 * clean HTTP status so Phase 3 REST handlers can translate mechanically.
 */
export const OPEN_TROVE_ERROR_CODES = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "VALIDATION_ERROR",
  "RATE_LIMITED",
  "NOT_FOUND",
  "PLUGIN_REJECTED",
] as const;

export type OpenTroveErrorCode = (typeof OPEN_TROVE_ERROR_CODES)[number];

const CODE_TO_HTTP: Record<OpenTroveErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  RATE_LIMITED: 429,
  NOT_FOUND: 404,
  PLUGIN_REJECTED: 422,
};

export class OpenTroveError extends Error {
  readonly code: OpenTroveErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: OpenTroveErrorCode, message: string, details?: unknown) {
    super(`[${code}] ${message}`);
    this.name = "OpenTroveError";
    this.code = code;
    this.status = CODE_TO_HTTP[code];
    this.details = details;
  }

  static validation(message: string, details?: unknown): OpenTroveError {
    return new OpenTroveError("VALIDATION_ERROR", message, details);
  }

  static notFound(message: string): OpenTroveError {
    return new OpenTroveError("NOT_FOUND", message);
  }

  static unauthorized(message = "Authentication required"): OpenTroveError {
    return new OpenTroveError("UNAUTHORIZED", message);
  }

  static forbidden(message = "You do not have access to this action"): OpenTroveError {
    return new OpenTroveError("FORBIDDEN", message);
  }

  static rateLimited(message = "Too many requests, slow down"): OpenTroveError {
    return new OpenTroveError("RATE_LIMITED", message);
  }

  static pluginRejected(pluginId: string, message: string): OpenTroveError {
    return new OpenTroveError(
      "PLUGIN_REJECTED",
      `Plugin "${pluginId}" rejected the action: ${message}`,
    );
  }
}
