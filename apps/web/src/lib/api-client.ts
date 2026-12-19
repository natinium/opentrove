/**
 * Browser-side SDK singleton over the co-located REST API v1. Relative
 * requests (`/api/v1/...`) keep cookies on the same origin, so the Better
 * Auth session travels automatically.
 */
import { createOpenTroveClient } from "@opentrove/client";

export const api = createOpenTroveClient({ baseUrl: "" });
