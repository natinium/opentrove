/**
 * @opentrove/client
 *
 * Phase 1 surface: the typed client factory stub. Real REST API v1 bindings
 * (OpenAPI 3.1-generated types) arrive in Phase 3.
 */

/** Options accepted by {@link createOpenTroveClient}. */
export interface CreateOpenTroveClientOptions {
  /** Base URL of an opentrove deployment, e.g. `https://opentrove-web.vercel.app`. */
  baseUrl: string;
  /** Scoped API key (Phase 3 `apiKey` auth strategy). */
  apiKey?: string;
  /** Bearer token for session auth. */
  bearerToken?: string;
  /** Request timeout in milliseconds. */
  timeoutMs?: number;
}

/** Method stubs reserved for the generated SDK (Phase 3). */
export interface OpenTroveClient {
  readonly baseUrl: string;
  readonly apiVersion: "v1";
}

/**
 * Creates a typed opentrove API client.
 *
 * Phase 1 returns a configured stub; Phase 3 wires real fetch bindings for
 * listings, ads, trust, chat, and admin endpoints.
 */
export function createOpenTroveClient(options: CreateOpenTroveClientOptions): OpenTroveClient {
  const { baseUrl } = options;
  if (!baseUrl) {
    throw new Error("createOpenTroveClient requires a baseUrl");
  }
  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    apiVersion: "v1",
  };
}
