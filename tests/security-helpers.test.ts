import { afterEach, describe, expect, it } from "vitest";
import { cleanString, finiteAmount, isUuid, oneOf } from "@/lib/api-validation";
import { decryptSecret, encryptSecret } from "@/lib/secret-crypto";
import { checkRateLimit } from "@/lib/integrations/chatbot-api/ratelimit";

const originalKey = process.env.AJAX_SECRET_ENCRYPTION_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.AJAX_SECRET_ENCRYPTION_KEY;
  else process.env.AJAX_SECRET_ENCRYPTION_KEY = originalKey;
});

describe("API validation helpers", () => {
  it("bounds strings, money, UUIDs and enums", () => {
    expect(cleanString("  hello world  ", 5)).toBe("hello");
    expect(finiteAmount("12.345")).toBe(12.35);
    expect(finiteAmount(-1)).toBeNull();
    expect(finiteAmount(Number.NaN)).toBeNull();
    expect(isUuid("123e4567-e89b-42d3-a456-426614174000")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(oneOf("paid", ["quote", "paid"] as const)).toBe("paid");
    expect(oneOf("owner", ["manager", "accountant"] as const)).toBeNull();
  });
});

describe("secret encryption", () => {
  it("fails closed without a valid 32-byte key", () => {
    delete process.env.AJAX_SECRET_ENCRYPTION_KEY;
    expect(encryptSecret("secret-value")).toBeNull();
  });

  it("round-trips AES-GCM ciphertext and rejects tampering", () => {
    process.env.AJAX_SECRET_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const encrypted = encryptSecret("secret-value");
    expect(encrypted).toMatch(/^v1\./);
    expect(encrypted).not.toContain("secret-value");
    expect(decryptSecret(encrypted)).toBe("secret-value");
    expect(decryptSecret(`${encrypted}x`)).toBeNull();
  });
});

describe("integration rate limiter", () => {
  it("limits repeated requests without exposing the raw key as bucket name", () => {
    const key = `test-${Date.now()}-${Math.random()}`;
    expect(checkRateLimit(key, 2).allowed).toBe(true);
    expect(checkRateLimit(key, 2).allowed).toBe(true);
    expect(checkRateLimit(key, 2).allowed).toBe(false);
  });
});
