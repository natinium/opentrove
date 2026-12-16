import { describe, expect, it } from "vitest";

import { DB_HEALTH_STATUS, dbSchema } from "../index.js";

describe("@opentrove/db", () => {
  it("exports the database health vocabulary", () => {
    expect(DB_HEALTH_STATUS.healthy).toBe("healthy");
    expect(DB_HEALTH_STATUS.degraded).toBe("degraded");
    expect(DB_HEALTH_STATUS.offline).toBe("offline");
  });

  it("reserves the schema namespace for Phase 2", () => {
    expect(dbSchema).toHaveProperty("tables");
    expect(dbSchema).toHaveProperty("relations");
  });
});
