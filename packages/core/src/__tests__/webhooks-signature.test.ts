import { createHmac, timingSafeEqual } from "node:crypto";
import { describe, expect, it } from "vitest";

import { signWebhookPayload, verifyWebhookSignature, WEBHOOK_EVENTS } from "../index";

const SECRET = "whsec_unit_test_key_0123456789";

describe("webhook HMAC-SHA256 signing", () => {
  it("signs payloads as sha256=<hex digest>", () => {
    const body = JSON.stringify({
      id: "0e2f3c4a",
      event: "listing.created",
      createdAt: "2026-12-16T00:00:00.000Z",
      data: { publicId: "AD-4821" },
    });
    const signature = signWebhookPayload(SECRET, body);
    expect(signature).toMatch(/^sha256=[0-9a-f]{64}$/);

    const expected = createHmac("sha256", SECRET).update(body, "utf8").digest("hex");
    expect(signature).toBe(`sha256=${expected}`);
  });

  it("produces identical signatures for identical bodies (deterministic)", () => {
    const body = JSON.stringify({ event: "boost.paid", data: {} });
    expect(signWebhookPayload(SECRET, body)).toBe(signWebhookPayload(SECRET, body));
  });

  it("verifies with crypto.timingSafeEqual against an independent digest", () => {
    const body = JSON.stringify({ event: "report.created", data: { publicId: "RPT-902" } });
    const signature = signWebhookPayload(SECRET, body);

    const digest = createHmac("sha256", SECRET).update(body, "utf8").digest("hex");
    const a = Buffer.from(signature, "utf8");
    const b = Buffer.from(`sha256=${digest}`, "utf8");
    expect(a.length).toBe(b.length);
    expect(timingSafeEqual(a, b)).toBe(true);

    expect(verifyWebhookSignature(SECRET, body, signature)).toBe(true);
  });

  it("rejects tampered bodies and wrong secrets", () => {
    const signature = signWebhookPayload(SECRET, JSON.stringify({ a: 1 }));
    expect(verifyWebhookSignature(SECRET, JSON.stringify({ a: 2 }), signature)).toBe(false);
    expect(verifyWebhookSignature("whsec_other", JSON.stringify({ a: 1 }), signature)).toBe(false);
  });

  it("rejects malformed signatures without throwing", () => {
    expect(verifyWebhookSignature(SECRET, "{}", "not-a-signature")).toBe(false);
    expect(verifyWebhookSignature(SECRET, "{}", "sha256=short")).toBe(false);
  });

  it("declares the six lifecycle events", () => {
    expect([...WEBHOOK_EVENTS]).toEqual([
      "listing.created",
      "listing.flagged",
      "listing.moderated",
      "report.created",
      "boost.paid",
      "kyc.verified",
    ]);
  });
});
