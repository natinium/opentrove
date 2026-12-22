/**
 * SDK contract tests for `@opentrove/client`.
 *
 * All network I/O is mocked by injecting a `fetch` double through the
 * factory's `fetch` option, so the tests exercise the real transport
 * pipeline — URL and query building, header assembly, envelope parsing,
 * timeout enforcement — without any server.
 */

import { describe, expect, it, vi } from "vitest";

import {
  createOpenTroveClient,
  type FetchLike,
  isOpenTroveClientError,
  OpenTroveClientError,
} from "../index.js";

const BASE_URL = "https://opentrove.example.com";

/** Input type the SDK hands to a fetch implementation. */
type FetchInput = Parameters<FetchLike>[0];

/** Builds a JSON `Response` with the standard success/error envelope. */
function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

/** Builds a `fetch` double that resolves with the given body for every call. */
function fetchOk(body: unknown) {
  return vi.fn(async (_input: FetchInput, _init?: RequestInit) => jsonResponse(body));
}

/** Captures the error a promise rejects with (fails when it resolves). */
async function catchPromise(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the promise to reject");
}

describe("@opentrove/client SDK", () => {
  it("(a) returns the unwrapped data payload from the success envelope", async () => {
    const fetchMock = fetchOk({ data: { id: "u_1", handle: "selam" } });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    await expect(client.me.get()).resolves.toEqual({ id: "u_1", handle: "selam" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("(b) throws OpenTroveClientError with status/code/details for the error envelope", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        {
          error: {
            code: "NOT_FOUND",
            message: "Listing AD-0000 not found",
            details: { listingId: "AD-0000" },
          },
        },
        { status: 404 },
      ),
    );
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const error = await catchPromise(client.listings.get("AD-0000"));
    expect(isOpenTroveClientError(error)).toBe(true);
    expect(error).toBeInstanceOf(OpenTroveClientError);
    if (isOpenTroveClientError(error)) {
      expect(error.status).toBe(404);
      expect(error.code).toBe("NOT_FOUND");
      expect(error.message).toBe("Listing AD-0000 not found");
      expect(error.details).toEqual({ listingId: "AD-0000" });
    }
  });

  it("(b) falls back to HTTP_ERROR for non-2xx responses without the envelope", async () => {
    const fetchMock = vi.fn(async () => new Response("<html>Bad Gateway</html>", { status: 502 }));
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const error = await catchPromise(client.categories.list());
    expect(isOpenTroveClientError(error)).toBe(true);
    if (isOpenTroveClientError(error)) {
      expect(error.status).toBe(502);
      expect(error.code).toBe("HTTP_ERROR");
      expect(error.message).toContain("502");
    }
  });

  it("(c) sends apiKey and bearerToken headers (plus static headers)", async () => {
    const fetchMock = fetchOk({ data: null });
    const client = createOpenTroveClient({
      baseUrl: BASE_URL,
      apiKey: "ot_live_key",
      bearerToken: "session-token",
      headers: { "x-custom": "yes" },
      fetch: fetchMock,
    });

    await client.me.get();
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init).toBeDefined();
    const headers = new Headers(init?.headers);
    expect(headers.get("x-api-key")).toBe("ot_live_key");
    expect(headers.get("authorization")).toBe("Bearer session-token");
    expect(headers.get("x-custom")).toBe("yes");
    expect(headers.get("accept")).toBe("application/json");
  });

  it("(d) builds the correct query string for listings.search", async () => {
    const fetchMock = fetchOk({ data: [], meta: { total: 0, nextCursor: null } });
    const client = createOpenTroveClient({ baseUrl: `${BASE_URL}/`, fetch: fetchMock });

    await client.listings.search({
      q: "macbook pro",
      category: "electronics",
      location: "addis-ababa",
      condition: "like_new",
      minPrice: 50000,
      maxPrice: 250000,
      verifiedOnly: true,
      attributes: { storage: { gte: 512 } },
      sort: "price_asc",
      limit: 10,
      cursor: "Y3Vyc29y",
    });

    const input = fetchMock.mock.calls[0]?.[0];
    expect(input).toBeDefined();
    const url = new URL(String(input));
    expect(url.origin).toBe(BASE_URL);
    expect(url.pathname).toBe("/api/v1/listings");
    expect(url.searchParams.get("q")).toBe("macbook pro");
    expect(url.searchParams.get("category")).toBe("electronics");
    expect(url.searchParams.get("location")).toBe("addis-ababa");
    expect(url.searchParams.get("condition")).toBe("like_new");
    expect(url.searchParams.get("minPrice")).toBe("50000");
    expect(url.searchParams.get("maxPrice")).toBe("250000");
    expect(url.searchParams.get("verifiedOnly")).toBe("true");
    expect(url.searchParams.get("attributes")).toBe(JSON.stringify({ storage: { gte: 512 } }));
    expect(url.searchParams.get("sort")).toBe("price_asc");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(url.searchParams.get("cursor")).toBe("Y3Vyc29y");
  });

  it("(d) JSON-encodes pre-stringified attributes filters verbatim", async () => {
    const fetchMock = fetchOk({ data: [] });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const encoded = JSON.stringify({ brand: { eq: "apple" } });
    await client.listings.search({ attributes: encoded, verifiedOnly: false });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("attributes")).toBe(encoded);
    expect(url.searchParams.get("verifiedOnly")).toBe("false");
  });

  it("exposes pagination meta through listings.searchPage", async () => {
    const fetchMock = fetchOk({
      data: [{ id: "l_1", publicId: "AD-1" }],
      meta: { total: 21, nextCursor: "cursor-2" },
    });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const page = await client.listings.searchPage({ limit: 20 });
    expect(page.items).toEqual([{ id: "l_1", publicId: "AD-1" }]);
    expect(page.meta?.total).toBe(21);
    expect(page.meta?.nextCursor).toBe("cursor-2");
  });

  it("(e) PATCHes /api/v1/me/preferences with the right body", async () => {
    const fetchMock = fetchOk({ data: { userId: "u_1", theme: "dark" } });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const preferences = await client.me.updatePreferences({ theme: "dark", compactCards: true });
    expect(preferences).toEqual({ userId: "u_1", theme: "dark" });

    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(input)).toBe(`${BASE_URL}/api/v1/me/preferences`);
    expect(init?.method).toBe("PATCH");
    expect(init?.body).toBe(JSON.stringify({ theme: "dark", compactCards: true }));
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
  });

  it("(f) maps timeouts to a clear typed error", async () => {
    // A fetch that never settles and ignores the abort signal — the SDK's
    // own timeout race must still reject promptly.
    const neverResolves: FetchLike = () => new Promise<Response>(() => {});
    const client = createOpenTroveClient({
      baseUrl: BASE_URL,
      fetch: neverResolves,
      timeoutMs: 20,
    });

    const error = await catchPromise(client.me.get());
    expect(isOpenTroveClientError(error)).toBe(true);
    if (isOpenTroveClientError(error)) {
      expect(error.code).toBe("TIMEOUT");
      expect(error.status).toBe(0);
      expect(error.message).toMatch(/timed out after 20ms/u);
    }
  });

  it("maps caller aborts to ABORTED through the low-level request", async () => {
    const neverResolves: FetchLike = () => new Promise<Response>(() => {});
    const client = createOpenTroveClient({
      baseUrl: BASE_URL,
      fetch: neverResolves,
      timeoutMs: 60_000,
    });
    const controller = new AbortController();
    const pending = client.request("GET", "/me", { signal: controller.signal });
    controller.abort();

    const error = await catchPromise(pending);
    expect(isOpenTroveClientError(error)).toBe(true);
    if (isOpenTroveClientError(error)) {
      expect(error.code).toBe("ABORTED");
      expect(error.status).toBe(0);
    }
  });

  it("maps fetch rejections to NETWORK_ERROR with the cause preserved", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const error = await catchPromise(client.categories.list());
    expect(isOpenTroveClientError(error)).toBe(true);
    if (isOpenTroveClientError(error)) {
      expect(error.code).toBe("NETWORK_ERROR");
      expect(error.status).toBe(0);
      expect(error.message).toContain("ECONNREFUSED");
    }
  });

  it("returns the raw CSV string for admin.listings with format csv", async () => {
    const csv = "id,publicId,title\nl_1,AD-1,MacBook Pro\n";
    const fetchMock = vi.fn(
      async (_input: FetchInput, _init?: RequestInit) => new Response(csv, { status: 200 }),
    );
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    await expect(client.admin.listings({ format: "csv" })).resolves.toBe(csv);
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/api/v1/admin/listings");
    expect(url.searchParams.get("format")).toBe("csv");
  });

  it("reads the webhook delivery ledger with the summary from envelope meta", async () => {
    const summary = {
      totalDeliveries: 8,
      successful: 5,
      failed: 3,
      successRate: 0.625,
      lastAttemptAt: "2026-12-21T12:00:00.000Z",
    };
    const delivery = {
      id: "d_1",
      event: "boost.paid",
      attempt: 2,
      ok: true,
      statusCode: 200,
      latencyMs: 121,
      requestPayload: { event: "boost.paid" },
      responseBody: '{"received":true}',
      errorText: null,
      createdAt: "2026-12-20T09:00:00.000Z",
    };
    const fetchMock = fetchOk({ data: [delivery], meta: { deliveriesSummary: summary, total: 8 } });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const result = await client.admin.webhookDeliveries("wh_1", { page: 2, pageSize: 10 });
    expect(result.items).toEqual([delivery]);
    expect(result.summary).toEqual(summary);
    expect(result.total).toBe(8);

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/api/v1/admin/webhooks/wh_1/deliveries");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("pageSize")).toBe("10");
  });

  it("posts delivery retries to the nested retry path", async () => {
    const retryResult = {
      ok: true,
      statusCode: 200,
      delivery: {
        id: "d_new",
        event: "boost.paid",
        attempt: 3,
        ok: true,
        statusCode: 200,
        latencyMs: 88,
        requestPayload: null,
        responseBody: null,
        errorText: null,
        createdAt: "2026-12-21T13:00:00.000Z",
      },
    };
    const fetchMock = fetchOk({ data: retryResult });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const result = await client.admin.retryWebhookDelivery("wh_1", "d_1");
    expect(result.ok).toBe(true);
    expect(result.delivery.attempt).toBe(3);

    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(input)).toBe(`${BASE_URL}/api/v1/admin/webhooks/wh_1/deliveries/d_1/retry`);
    expect(init?.method).toBe("POST");
  });

  it("fetches the duplicate-detection report from /admin/listings/similar", async () => {
    const report = {
      listing: {
        id: "l_1",
        publicId: "AD-4821",
        title: "MacBook Pro M4 Max",
        priceCents: 189000,
        status: "flagged",
        createdAt: "2026-12-20T09:00:00.000Z",
        sellerHandle: "elena",
      },
      priceContext: { categoryMedianCents: 150000, deltaPct: 26, direction: "above" },
      matches: [
        {
          id: "l_2",
          publicId: "AD-4808",
          title: "Macbook Pro M4 Max",
          priceCents: 190000,
          status: "pending",
          createdAt: "2026-12-21T09:00:00.000Z",
          similarity: 96,
          sameSeller: false,
          sellerHandle: "dawit",
          sellerKycStatus: "unverified",
          sellerAuditCount: 2,
        },
      ],
      clusterSize: 1,
      threshold: 0.55,
    };
    const fetchMock = fetchOk({ data: report });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const result = await client.admin.listingSimilarity("AD-4821", { threshold: 0.7 });
    expect(result).toEqual(report);
    expect(result.clusterSize).toBe(1);
    expect(result.matches[0]?.sameSeller).toBe(false);

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/api/v1/admin/listings/similar");
    expect(url.searchParams.get("id")).toBe("AD-4821");
    expect(url.searchParams.get("threshold")).toBe("0.7");
    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(input)).toBe(
      `${BASE_URL}/api/v1/admin/listings/similar?id=AD-4821&threshold=0.7`,
    );
    expect(init?.method).toBe("GET");
  });

  it("fetches the attribute-impact report from /admin/categories/{id}/impact", async () => {
    const impact = {
      categoryId: "c_1",
      categorySlug: "electronics",
      key: "battery_health",
      total: 5,
      active: 2,
    };
    const fetchMock = fetchOk({ data: impact });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const result = await client.admin.categoryImpact("c_1", "battery_health");
    expect(result.active).toBe(2);
    expect(result.total).toBe(5);

    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(input)).toBe(`${BASE_URL}/api/v1/admin/categories/c_1/impact?key=battery_health`);
    expect(init?.method).toBe("GET");
  });

  it("posts assignments to the moderation assign path", async () => {
    const assignResult = {
      listing: {
        id: "l_1",
        publicId: "AD-4821",
        status: "pending",
        statusChangedAt: "2026-12-21T15:00:00.000Z",
        assignedToUserId: "u_9",
      },
      assignee: { id: "u_9", handle: "moderator" },
      action: "assigned",
    };
    const fetchMock = fetchOk({ data: assignResult });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const result = await client.admin.assignModeration("AD-4821", "u_9");
    expect(result.action).toBe("assigned");
    expect(result.assignee?.handle).toBe("moderator");

    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(input)).toBe(`${BASE_URL}/api/v1/admin/moderation/AD-4821/assign`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ assigneeId: "u_9" });

    const unassignMock = fetchOk({
      data: { ...assignResult, assignee: null, action: "unassigned" },
    });
    const client2 = createOpenTroveClient({ baseUrl: BASE_URL, fetch: unassignMock });
    const unassigned = await client2.admin.assignModeration("AD-4821", null);
    expect(unassigned.action).toBe("unassigned");
    expect(JSON.parse(String(unassignMock.mock.calls[0]?.[1]?.body))).toEqual({ assigneeId: null });
  });

  it("sends the assignee facet query for admin.listings", async () => {
    const fetchMock = fetchOk({ data: { items: [] } });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    await client.admin.listings({ assignee: "unassigned", page: 2 });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("assignee")).toBe("unassigned");
    expect(url.searchParams.get("page")).toBe("2");
  });

  it("forwards plugin calls to /api/v1/plugins/{pluginId}{path}", async () => {
    const fetchMock = fetchOk({ data: { packages: [] } });
    const client = createOpenTroveClient({ baseUrl: BASE_URL, fetch: fetchMock });

    const result = await client.plugins.call("opentrove-featured-boosts", "GET", "/packages");
    expect(result).toEqual({ packages: [] });
    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(input)).toBe(`${BASE_URL}/api/v1/plugins/opentrove-featured-boosts/packages`);
    expect(init?.method).toBe("GET");
    expect(init?.body).toBeUndefined();
  });

  it("rejects unknown catch values in the type guard", () => {
    expect(isOpenTroveClientError(new Error("plain"))).toBe(false);
    expect(isOpenTroveClientError("OpenTroveClientError")).toBe(false);
    expect(isOpenTroveClientError(null)).toBe(false);
  });
});
