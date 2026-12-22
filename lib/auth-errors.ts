// Pure auth helpers: email normalization, error classification, callback parsing.
// Kept dependency-free so they can be unit-tested without Supabase.

export function normalizeEmail(value: FormDataEntryValue | string | null | undefined): string {
  return String(value || "").trim().toLowerCase().slice(0, 320);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmailFormat(email: string): boolean {
  return email.length <= 320 && EMAIL_RE.test(email);
}

export type AuthErrorCode =
  | "invalid_email"
  | "invalid_credentials"
  | "email_not_confirmed"
  | "rate_limit"
  | "otp_invalid"
  | "otp_expired"
  | "weak_password"
  | "user_exists"
  | "password_required"
  | "reset_expired"
  | "reset_browser"
  | "generic";

type AuthErrorLike = {
  message?: string | null;
  code?: string | null;
  status?: number | null;
};

/** Map a Supabase Auth error to a stable, user-facing error code. */
export function classifyAuthError(error: AuthErrorLike | null | undefined): AuthErrorCode {
  const code = String(error?.code || "").toLowerCase();
  const m = String(error?.message || "").toLowerCase();
  const status = error?.status ?? 0;

  if (
    code.includes("rate_limit") ||
    status === 429 ||
    m.includes("rate limit") ||
    m.includes("too many")
  )
    return "rate_limit";
  if (code === "invalid_credentials" || m.includes("invalid login credentials"))
    return "invalid_credentials";
  if (code === "email_not_confirmed" || m.includes("email not confirmed"))
    return "email_not_confirmed";
  if (
    code === "email_address_invalid" ||
    code === "validation_failed" ||
    m.includes("unable to validate email") ||
    m.includes("invalid format") ||
    (m.includes("invalid") && m.includes("email") && !m.includes("credentials"))
  )
    return "invalid_email";
  if (code === "otp_expired" || m.includes("token has expired") || m.includes("otp expired"))
    return "otp_expired";
  if (
    m.includes("token") ||
    m.includes("otp") ||
    m.includes("verification code") ||
    m.includes("invalid code")
  )
    return "otp_invalid";
  if (code === "weak_password" || m.includes("password should be") || m.includes("weak password"))
    return "weak_password";
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    m.includes("already registered") ||
    m.includes("already exists")
  )
    return "user_exists";
  return "generic";
}

export type CallbackParams = {
  kind: "error" | "code" | "token_hash" | "fragment_session" | "none";
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  errorCode: string | null;
  next: string | null;
};

const OTP_TYPES = new Set(["recovery", "email", "signup", "magiclink", "invite", "email_change"]);

export function isSupportedOtpType(type: string | null | undefined): boolean {
  return !!type && OTP_TYPES.has(type);
}

/** Parse an auth callback URL's query + fragment into one normalized shape. */
export function parseCallbackParams(search: string, hash: string): CallbackParams {
  const q = new URLSearchParams(search.replace(/^\?/, ""));
  const f = new URLSearchParams(hash.replace(/^#/, ""));
  const get = (k: string) => q.get(k) || f.get(k) || null;

  const errorCode = get("error_code") || get("error");
  const code = q.get("code");
  const tokenHash = get("token_hash");
  const accessToken = f.get("access_token");
  const refreshToken = f.get("refresh_token");

  let kind: CallbackParams["kind"] = "none";
  if (errorCode) kind = "error";
  else if (tokenHash) kind = "token_hash";
  else if (code) kind = "code";
  else if (accessToken && refreshToken) kind = "fragment_session";

  return {
    kind,
    code,
    tokenHash,
    type: get("type"),
    accessToken,
    refreshToken,
    errorCode,
    next: q.get("next"),
  };
}

/** True when a PKCE exchange failed because the verifier cookie is absent
 *  (link opened in a different browser/profile than the reset request). */
export function isPkceVerifierMissing(error: AuthErrorLike | null | undefined): boolean {
  const code = String(error?.code || "").toLowerCase();
  const m = String(error?.message || "").toLowerCase();
  return (
    code === "pkce_code_verifier_not_found" ||
    m.includes("code verifier") ||
    m.includes("both auth code and code verifier")
  );
}
