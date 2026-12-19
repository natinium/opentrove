/**
 * Internal fetch plumbing shared by every SDK namespace.
 *
 * Responsibilities: URL + query-string building (objects are JSON-encoded),
 * header assembly (performed once in `createTransport` and reused per
 * request), timeout enforcement via `AbortSignal.timeout` combined with any
 * caller-supplied signal, and parsing of the standard response envelope
 * (`{ data, meta? }` on success, `{ error: { code, message, details? } }` on
 * failure) onto typed values or {@link OpenTroveClientError}s.
 *
 * The transport is deliberately framework-agnostic: it only touches web
 * platform primitives (`fetch`, `URLSearchParams`, `Headers`, `AbortSignal`)
 * so the SDK runs unchanged in browsers, Node, and React Native.
 */

import { OpenTroveClientError } from "./error";
import type { ApiErrorBody, ApiMeta, FetchLike, HttpMethod, RequestCredentials } from "./types";

/** Default request timeout (15 seconds). Pass `timeoutMs: 0` to disable. */
export const DEFAULT_TIMEOUT_MS = 15_000;

/** Query parameter values accepted by the transport. */
export type QueryValue = string | number | boolean | object | null | undefined;

/** Per-request options for the transport. */
export interface RequestOptions {
  /** Query parameters; `undefined`/`null` entries are skipped. */
  query?: Record<string, QueryValue>;
  /** JSON-serializable request body (`content-type` is set automatically). */
  body?: unknown;
  /** Caller-controlled abort signal, combined with the timeout signal. */
  signal?: AbortSignal;
}

/** Envelope payload returned by every 2xx response. */
export interface Envelope<T> {
  data: T;
  meta?: ApiMeta;
}

/** Immutable transport configuration resolved from the factory options. */
export interface TransportConfig {
  /** Request root, e.g. `https://host/api/v1`. */
  apiRoot: string;
  /** Static headers (including auth) applied to every request. */
  headers: Record<string, string>;
  /** Optional RequestCredentials forwarded to fetch (browser cookies). */
  credentials?: RequestCredentials;
  /** Fetch implementation (injected or the platform global). */
  fetchImpl: FetchLike;
  /** Timeout in ms (0 disables). */
  timeoutMs: number;
}

/** The request surface handed to namespace factories. */
export interface Transport {
  /** Performs a JSON request and returns the parsed envelope. */
  request<TData = unknown>(
    method: HttpMethod,
    path: string,
    options?: RequestOptions,
  ): Promise<Envelope<TData>>;
  /** Performs a request and returns the raw response body as text (CSV, ...). */
  requestText(method: HttpMethod, path: string, options?: RequestOptions): Promise<string>;
}

/**
 * Serializes a query record into a query string. `undefined`/`null` values
 * are skipped, booleans render as `"true"`/`"false"`, and plain objects
 * (e.g. the search `attributes` filter map) are JSON-encoded — matching what
 * the API's query schemas expect.
 */
export function buildQueryString(query: Record<string, QueryValue> | undefined): string {
  if (!query) {
    return "";
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value === "boolean") {
      params.set(key, value ? "true" : "false");
    } else if (typeof value === "object") {
      params.set(key, JSON.stringify(value));
    } else {
      params.set(key, String(value));
    }
  }
  const encoded = params.toString();
  return encoded === "" ? "" : `?${encoded}`;
}

/**
 * Combines abort signals: the returned signal aborts as soon as any input
 * aborts. Prefers the platform combinator (`AbortSignal.any`, which manages
 * listener cleanup natively) and falls back to a manual controller for
 * runtimes without it — older React Native, exotic browsers. `undefined`
 * inputs are dropped; when nothing remains, `undefined` is returned.
 */
function combineSignals(
  callerSignal: AbortSignal | undefined,
  timeoutSignal: AbortSignal | undefined,
): AbortSignal | undefined {
  const signals: AbortSignal[] = [];
  if (callerSignal !== undefined) {
    signals.push(callerSignal);
  }
  if (timeoutSignal !== undefined) {
    signals.push(timeoutSignal);
  }
  if (signals.length === 0) {
    return undefined;
  }
  if (signals.length === 1) {
    return signals[0];
  }
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any(signals);
  }
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

/**
 * Invokes fetch with timeout enforcement. The combined signal is passed to
 * fetch (well-behaved implementations abort on their own), and — because a
 * custom fetch may ignore signals entirely — the call is additionally raced
 * against the abort event, guaranteeing a timely typed rejection either way.
 */
async function send(
  url: string,
  init: RequestInit,
  callerSignal: AbortSignal | undefined,
  config: TransportConfig,
): Promise<Response> {
  const timeoutMs = config.timeoutMs;
  const timeoutSignal = timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : undefined;
  const signal = combineSignals(callerSignal, timeoutSignal);
  const finalInit: RequestInit = signal === undefined ? init : { ...init, signal };
  const fetchPromise = Promise.resolve(config.fetchImpl(url, finalInit));
  if (signal === undefined) {
    return fetchPromise;
  }

  return new Promise<Response>((resolve, reject) => {
    const onAbort = () => {
      if (callerSignal?.aborted) {
        reject(
          new OpenTroveClientError(
            0,
            "ABORTED",
            `Request to ${url} was aborted by the caller`,
            undefined,
            { cause: callerSignal.reason },
          ),
        );
        return;
      }
      reject(
        new OpenTroveClientError(
          0,
          "TIMEOUT",
          `Request to ${url} timed out after ${timeoutMs}ms`,
          undefined,
          { cause: timeoutSignal?.reason },
        ),
      );
    };
    signal.addEventListener("abort", onAbort, { once: true });
    // A caller may hand over an already-aborted signal; fire immediately.
    if (signal.aborted) {
      onAbort();
      return;
    }
    fetchPromise.then(
      (response) => {
        signal.removeEventListener("abort", onAbort);
        resolve(response);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        if (signal.aborted) {
          // The fetch honored the (combined) signal and rejected with a raw
          // AbortError; surface the typed abort/timeout error instead.
          onAbort();
          return;
        }
        reject(error);
      },
    );
  });
}

/** Maps a transport-level fetch rejection onto the typed SDK error. */
function toNetworkError(error: unknown, url: string): OpenTroveClientError {
  const reason = error instanceof Error ? error.message : String(error);
  return new OpenTroveClientError(
    0,
    "NETWORK_ERROR",
    `Request to ${url} failed: ${reason}`,
    undefined,
    {
      cause: error,
    },
  );
}

/** Parses a JSON body defensively, returning `undefined` on failure. */
function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Narrows a parsed body onto the server error envelope shape. */
function isErrorEnvelope(value: unknown): value is { error: ApiErrorBody } {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const error = (value as { error?: unknown }).error;
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const { code, message } = error as { code?: unknown; message?: unknown };
  return typeof code === "string" && typeof message === "string";
}

/**
 * Builds the typed error for a non-2xx response: the server error envelope
 * when recognizable, otherwise a generic `HTTP_ERROR` carrying a body
 * snippet for debugging (reverse proxies, HTML error pages, ...).
 */
function toHttpError(
  status: number,
  statusText: string,
  body: string,
  url: string,
): OpenTroveClientError {
  const payload = body === "" ? undefined : tryParseJson(body);
  if (isErrorEnvelope(payload)) {
    return new OpenTroveClientError(
      status,
      payload.error.code,
      payload.error.message,
      payload.error.details,
    );
  }
  const snippet = body.trim().slice(0, 200) || "(empty body)";
  const reason = statusText.trim() === "" ? "" : ` ${statusText.trim()}`;
  return new OpenTroveClientError(
    status,
    "HTTP_ERROR",
    `Request to ${url} failed with HTTP ${status}${reason}: ${snippet}`,
  );
}

/** Truncates a body snippet for error details. */
function snippetOf(text: string): string {
  return text.length > 200 ? `${text.slice(0, 200)}...` : text;
}

/** Reads a 2xx response body onto the success envelope (lenient fallback). */
function readEnvelope<TData>(response: Response, body: string, url: string): Envelope<TData> {
  if (body === "") {
    return { data: undefined as TData };
  }
  const payload = tryParseJson(body);
  if (payload === undefined) {
    throw new OpenTroveClientError(
      response.status,
      "INVALID_RESPONSE",
      `Response from ${url} was not valid JSON`,
      snippetOf(body),
    );
  }
  if (typeof payload === "object" && payload !== null && "data" in payload) {
    const envelope = payload as { data: unknown; meta?: unknown };
    return { data: envelope.data as TData, meta: envelope.meta as ApiMeta | undefined };
  }
  // Lenient fallback: plugin passthroughs and future endpoints may return
  // bare JSON; treat the whole payload as the data value.
  return { data: payload as TData };
}

/**
 * Creates the transport used by every namespace method. All static
 * configuration (headers, credentials, fetch, timeout) is resolved once in
 * the client factory and baked in here.
 */
export function createTransport(config: TransportConfig): Transport {
  const buildRequest = (
    method: HttpMethod,
    path: string,
    options: RequestOptions | undefined,
  ): { url: string; init: RequestInit } => {
    const url = `${config.apiRoot}${path}${buildQueryString(options?.query)}`;
    const headers = new Headers(config.headers);
    const init: RequestInit = {
      method,
      headers,
      ...(config.credentials !== undefined ? { credentials: config.credentials } : {}),
    };
    if (options?.body !== undefined) {
      headers.set("content-type", "application/json");
      init.body = JSON.stringify(options.body);
    }
    return { url, init };
  };

  return {
    async request<TData = unknown>(
      method: HttpMethod,
      path: string,
      options?: RequestOptions,
    ): Promise<Envelope<TData>> {
      const { url, init } = buildRequest(method, path, options);
      let response: Response;
      try {
        response = await send(url, init, options?.signal, config);
      } catch (error) {
        if (error instanceof OpenTroveClientError) {
          throw error;
        }
        throw toNetworkError(error, url);
      }
      const body = await response.text();
      if (!response.ok) {
        throw toHttpError(response.status, response.statusText, body, url);
      }
      return readEnvelope<TData>(response, body, url);
    },

    async requestText(method: HttpMethod, path: string, options?: RequestOptions): Promise<string> {
      const { url, init } = buildRequest(method, path, options);
      let response: Response;
      try {
        response = await send(url, init, options?.signal, config);
      } catch (error) {
        if (error instanceof OpenTroveClientError) {
          throw error;
        }
        throw toNetworkError(error, url);
      }
      const body = await response.text();
      if (!response.ok) {
        throw toHttpError(response.status, response.statusText, body, url);
      }
      return body;
    },
  };
}
