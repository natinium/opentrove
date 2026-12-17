/**
 * Typed SDK error for `@opentrove/client`.
 *
 * Every failed request — server error envelope, non-envelope HTTP failure,
 * timeout, caller abort, or network fault — surfaces as an
 * {@link OpenTroveClientError} so callers need exactly one catch path.
 *
 * Error codes:
 * - Server envelope codes (`NOT_FOUND`, `VALIDATION_ERROR`, `RATE_LIMITED`,
 *   `FORBIDDEN`, `UNAUTHORIZED`, `PLUGIN_REJECTED`, ...) are passed through
 *   verbatim from `{ "error": { "code", "message", "details"? } }`.
 * - {@link OpenTroveClientErrorCode} values are produced by the SDK itself
 *   for responses without a usable envelope and for transport failures.
 */

/**
 * Codes produced by the SDK itself (never by the server envelope). Codes
 * carried over from the server error envelope are open-ended strings.
 */
export type OpenTroveClientErrorCode =
  /** Non-2xx response whose body is not a recognizable error envelope. */
  | "HTTP_ERROR"
  /** The request exceeded `timeoutMs` (default 15s). `status` is `0`. */
  | "TIMEOUT"
  /** The caller aborted the request via its `AbortSignal`. `status` is `0`. */
  | "ABORTED"
  /** The fetch call itself rejected (offline, DNS, TLS). `status` is `0`. */
  | "NETWORK_ERROR"
  /** 2xx response whose body is not valid JSON. */
  | "INVALID_RESPONSE";

/**
 * Error thrown by every SDK method.
 *
 * `status` is the HTTP status code, or `0` when the request never received
 * an HTTP response (timeout, abort, network failure).
 */
export class OpenTroveClientError extends Error {
  /** HTTP status code, or `0` for transport-level failures (no response). */
  readonly status: number;
  /** Server envelope code, or one of the {@link OpenTroveClientErrorCode}s. */
  readonly code: string;
  /** Optional structured payload from the server error envelope. */
  readonly details?: unknown;

  /**
   * @param status HTTP status code (`0` when no response was received).
   * @param code Server envelope code or an SDK transport code.
   * @param message Human-readable failure description.
   * @param details Optional structured details from the error envelope.
   * @param options Optional `cause` preserved for chained diagnostics.
   */
  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "OpenTroveClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Type guard for {@link OpenTroveClientError}.
 *
 * Beyond `instanceof` (which can fail across duplicated bundle copies), the
 * guard accepts any Error-shaped value carrying the SDK error's own fields,
 * so consumers can safely narrow unknown catch values.
 */
export function isOpenTroveClientError(value: unknown): value is OpenTroveClientError {
  if (value instanceof OpenTroveClientError) {
    return true;
  }
  if (typeof value !== "object" || value === null || !(value instanceof Error)) {
    return false;
  }
  const candidate = value as { name?: unknown; status?: unknown; code?: unknown };
  return (
    candidate.name === "OpenTroveClientError" &&
    typeof candidate.status === "number" &&
    typeof candidate.code === "string"
  );
}
