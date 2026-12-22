import { describe, expect, it } from "vitest";
import {
  classifyAuthError,
  isPkceVerifierMissing,
  isValidEmailFormat,
  normalizeEmail,
  parseCallbackParams,
} from "@/lib/auth-errors";

describe("normalizeEmail / isValidEmailFormat", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  User@Example.COM ")).toBe("user@example.com");
    expect(normalizeEmail(null)).toBe("");
  });
  it("accepts normal addresses, rejects malformed ones", () => {
    expect(isValidEmailFormat("skjoy22@gmail.com")).toBe(true);
    expect(isValidEmailFormat("a@b.co")).toBe(true);
    expect(isValidEmailFormat("not-an-email")).toBe(false);
    expect(isValidEmailFormat("a@b")).toBe(false);
    expect(isValidEmailFormat("a b@c.com")).toBe(false);
    expect(isValidEmailFormat("@c.com")).toBe(false);
    expect(isValidEmailFormat("")).toBe(false);
  });
});

describe("classifyAuthError", () => {
  it("distinguishes wrong credentials from invalid email format", () => {
    expect(
      classifyAuthError({ message: "Invalid login credentials", code: "invalid_credentials", status: 400 })
    ).toBe("invalid_credentials");
    expect(
      classifyAuthError({ message: "Unable to validate email address: invalid format", code: "validation_failed" })
    ).toBe("invalid_email");
  });
  it("maps unconfirmed, rate limit, otp and weak password", () => {
    expect(classifyAuthError({ message: "Email not confirmed", code: "email_not_confirmed" })).toBe(
      "email_not_confirmed"
    );
    expect(classifyAuthError({ message: "Email rate limit exceeded", status: 429 })).toBe("rate_limit");
    expect(classifyAuthError({ message: "Token has expired or is invalid", code: "otp_expired" })).toBe(
      "otp_expired"
    );
    expect(classifyAuthError({ message: "Invalid token" })).toBe("otp_invalid");
    expect(
      classifyAuthError({ message: "Password should be at least 6 characters", code: "weak_password" })
    ).toBe("weak_password");
    expect(classifyAuthError({ message: "User already registered" })).toBe("user_exists");
    expect(classifyAuthError({ message: "something unexpected" })).toBe("generic");
    expect(classifyAuthError(null)).toBe("generic");
  });
});

describe("parseCallbackParams", () => {
  it("parses token_hash recovery links", () => {
    const p = parseCallbackParams("?type=recovery&next=%2Fadmin&token_hash=abc123", "");
    expect(p.kind).toBe("token_hash");
    expect(p.tokenHash).toBe("abc123");
    expect(p.type).toBe("recovery");
    expect(p.next).toBe("/admin");
  });
  it("parses PKCE code and fragment sessions", () => {
    expect(parseCallbackParams("?code=xyz&type=recovery", "").kind).toBe("code");
    const frag = parseCallbackParams("", "#access_token=a&refresh_token=r&type=recovery");
    expect(frag.kind).toBe("fragment_session");
    expect(frag.type).toBe("recovery");
  });
  it("parses Supabase error redirects", () => {
    const p = parseCallbackParams(
      "?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      ""
    );
    expect(p.kind).toBe("error");
    expect(p.errorCode).toBe("otp_expired");
  });
  it("reports none for a bare callback", () => {
    expect(parseCallbackParams("?next=%2Fmerchant", "").kind).toBe("none");
  });
});

describe("isPkceVerifierMissing", () => {
  it("detects the cross-browser verifier failure", () => {
    expect(isPkceVerifierMissing({ code: "pkce_code_verifier_not_found" })).toBe(true);
    expect(
      isPkceVerifierMissing({ message: "both auth code and code verifier should be non-empty" })
    ).toBe(true);
    expect(isPkceVerifierMissing({ message: "Invalid login credentials" })).toBe(false);
  });
});
