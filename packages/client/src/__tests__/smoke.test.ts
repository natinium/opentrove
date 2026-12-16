import { describe, expect, it } from "vitest";

import { createOpenTroveClient } from "../index.js";

describe("@opentrove/client", () => {
  it("creates a typed client stub bound to API v1", () => {
    const client = createOpenTroveClient({ baseUrl: "https://opentrove-web.vercel.app/" });
    expect(client.baseUrl).toBe("https://opentrove-web.vercel.app");
    expect(client.apiVersion).toBe("v1");
  });

  it("requires a baseUrl", () => {
    expect(() => createOpenTroveClient({ baseUrl: "" })).toThrow(/baseUrl/u);
  });
});
