import { describe, expect, it } from "vitest";
import { maskSecret, MASKED_SECRET_PLACEHOLDER } from "@/lib/secrets";

describe("maskSecret", () => {
  it("never returns the full secret", () => {
    const secret = "0123456789abcdef0123456789abcdef";
    const masked = maskSecret(secret);
    expect(masked).not.toContain(secret);
    expect(masked).toBe("0123••••••••cdef");
  });

  it("fully masks short secrets", () => {
    expect(maskSecret("short")).toBe("••••••••");
  });

  it("handles missing secrets", () => {
    expect(maskSecret(null)).toBe("Not configured");
    expect(maskSecret(undefined)).toBe("Not configured");
    expect(MASKED_SECRET_PLACEHOLDER).not.toMatch(/[A-Za-z0-9]/);
  });
});
