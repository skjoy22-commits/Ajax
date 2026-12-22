import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { PasswordInput } from "@/components/password-input";

describe("PasswordInput eye toggle", () => {
  it("defaults hidden with a non-submit accessible toggle", () => {
    const html = renderToString(
      createElement(PasswordInput, {
        name: "pw-password",
        autoComplete: "current-password",
        required: true,
        locale: "bn",
      })
    );
    expect(html).toContain('type="password"');
    expect(html).toContain('name="pw-password"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("পাসওয়ার্ড দেখুন");
  });

  it("labels secret fields distinctly in English", () => {
    const html = renderToString(
      createElement(PasswordInput, { fieldLabel: "Gemini API key", tone: "light" })
    );
    expect(html).toContain('aria-label="Show Gemini API key"');
  });
});
