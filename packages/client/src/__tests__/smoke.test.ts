import { describe, expect, it } from "vitest";

import { createOpenTroveClient } from "../index.js";

describe("@opentrove/client", () => {
  it("creates a typed client stub bound to API v1", () => {
    const client = createOpenTroveClient({ baseUrl: "https://opentrove-web.vercel.app/" });
    expect(client.baseUrl).toBe("https://opentrove-web.vercel.app");
    expect(client.apiVersion).toBe("v1");
  });

  it("accepts an empty baseUrl for same-origin (relative) requests", () => {
    const client = createOpenTroveClient({ baseUrl: "" });
    expect(client.baseUrl).toBe("");
    expect(client.apiVersion).toBe("v1");
  });
});
