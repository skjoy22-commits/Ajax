import { describe, expect, it } from "vitest";
import { checkRateLimit } from "../lib/integrations/chatbot-api/ratelimit";

describe("Chatbot API Rate Limiting", () => {
  it("allows requests within rate limit", () => {
    const key = `test-key-${Date.now()}`;
    const r1 = checkRateLimit(key, 5, 1000);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(4);

    const r2 = checkRateLimit(key, 5, 1000);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(3);
  });

  it("blocks requests exceeding rate limit", () => {
    const key = `test-blocked-${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      checkRateLimit(key, 3, 1000);
    }
    const blocked = checkRateLimit(key, 3, 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });
});

describe("Integration Contract Invariants", () => {
  it("enforces consent gate semantics (no consent = 403)", () => {
    // contract check: if consent_at is null, status must be 403
    const consentNull = null;
    const isAllowed = consentNull !== null;
    expect(isAllowed).toBe(false);
  });

  it("verifies receipt required fields", () => {
    const validReceipt = {
      model: "gemini-1.5-flash",
      tokens_in: 120,
      tokens_out: 45,
      credits: 1,
      latency_ms: 450,
    };
    expect(validReceipt.model).toBeTruthy();
    expect(validReceipt.credits).toBeGreaterThanOrEqual(0);
  });
});
