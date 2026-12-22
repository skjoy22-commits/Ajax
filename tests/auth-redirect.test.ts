import { describe, expect, it } from "vitest";
import {
  authOriginFromHeaders,
  isAllowedAuthHost,
  safeNextPath,
  validateNewPassword,
  withNextParam,
} from "@/lib/auth-redirect";

describe("safeNextPath", () => {
  it("preserves Admin and nested internal paths", () => {
    expect(safeNextPath("/admin")).toBe("/admin");
    expect(safeNextPath("/admin/orders?status=pending")).toBe(
      "/admin/orders?status=pending"
    );
  });

  it("rejects open redirects and malformed values", () => {
    expect(safeNextPath("https://evil.example/admin")).toBe("/merchant");
    expect(safeNextPath("//evil.example/admin")).toBe("/merchant");
    expect(safeNextPath("/\\evil.example")).toBe("/merchant");
    expect(safeNextPath("")).toBe("/merchant");
    expect(safeNextPath(null, "/login")).toBe("/login");
  });

  it("builds encoded next parameters", () => {
    expect(withNextParam("/login?step=verify", "/admin")).toBe(
      "/login?step=verify&next=%2Fadmin"
    );
  });
});

describe("auth origin", () => {
  it("allows production and this Vercel project's Preview hosts", () => {
    expect(isAllowedAuthHost("ajax-liard.vercel.app")).toBe(true);
    expect(
      isAllowedAuthHost("ajax-5eb5fxgmd-skjoy22-gmailcoms-projects.vercel.app")
    ).toBe(true);
    expect(isAllowedAuthHost("evil.example")).toBe(false);
  });

  it("uses the current Preview origin and ignores forged hosts", () => {
    expect(
      authOriginFromHeaders(
        new Headers({
          host: "ajax-5eb5fxgmd-skjoy22-gmailcoms-projects.vercel.app",
          "x-forwarded-proto": "https",
        })
      )
    ).toBe("https://ajax-5eb5fxgmd-skjoy22-gmailcoms-projects.vercel.app");

    expect(
      authOriginFromHeaders(new Headers({ host: "evil.example" }))
    ).toBe("https://ajax-liard.vercel.app");
  });
});

describe("validateNewPassword", () => {
  it("requires at least eight characters and matching confirmation", () => {
    expect(validateNewPassword("short", "short")).toEqual({
      ok: false,
      code: "too_short",
    });
    expect(validateNewPassword("long-enough", "different")).toEqual({
      ok: false,
      code: "mismatch",
    });
    expect(validateNewPassword("long-enough", "long-enough")).toEqual({
      ok: true,
    });
  });
});
