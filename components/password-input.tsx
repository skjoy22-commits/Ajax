"use client";

import { useState, type InputHTMLAttributes } from "react";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  locale?: "bn" | "en";
  /** Accessible field name used in the show/hide label, e.g. "password" / "API key". */
  fieldLabel?: string;
  tone?: "dark" | "light";
};

/**
 * Password/secret field with an eye show/hide toggle.
 * Default hidden; the toggle is type="button" so it never submits the form,
 * and each instance keeps its own visibility state (new vs confirm password).
 */
export function PasswordInput({
  locale = "en",
  fieldLabel,
  tone = "dark",
  className = "",
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const bn = locale === "bn";
  const label = fieldLabel ?? (bn ? "পাসওয়ার্ড" : "password");
  const toggleLabel = visible
    ? bn
      ? `${label} লুকান`
      : `Hide ${label}`
    : bn
      ? `${label} দেখুন`
      : `Show ${label}`;

  return (
    <span className="relative block">
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={`${className} min-h-11 pr-11`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={toggleLabel}
        aria-pressed={visible}
        title={toggleLabel}
        tabIndex={0}
        className={`absolute inset-y-0 right-0 flex min-h-11 w-11 cursor-pointer items-center justify-center rounded-r-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-500 ${
          tone === "dark"
            ? "text-zinc-400 hover:text-brass-300"
            : "text-ink-500 hover:text-ink-900"
        }`}
      >
        {visible ? (
          <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0112 5c5 0 8.6 4.3 9.7 7a12.6 12.6 0 01-2.9 3.7M6.6 6.9A12.4 12.4 0 002.3 12c1.1 2.7 4.7 7 9.7 7 1.5 0 2.9-.4 4.1-1M9.9 9.9a3 3 0 104.2 4.2" />
          </svg>
        ) : (
          <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.3 12C3.4 9.3 7 5 12 5s8.6 4.3 9.7 7c-1.1 2.7-4.7 7-9.7 7s-8.6-4.3-9.7-7z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </span>
  );
}
