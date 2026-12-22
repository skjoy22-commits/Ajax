const DEFAULT_NEXT = "/merchant";
const MAX_NEXT_LENGTH = 500;

const ALLOWED_HOSTS = new Set([
  "ajax-liard.vercel.app",
  "socialpark.site",
  "www.socialpark.site",
  "localhost",
  "127.0.0.1",
]);

export function safeNextPath(
  value: string | FormDataEntryValue | null | undefined,
  fallback = DEFAULT_NEXT
): string {
  const next = String(value || "").trim();
  if (
    !next ||
    next.length > MAX_NEXT_LENGTH ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(next)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(next, "https://ajax.local");
    if (parsed.origin !== "https://ajax.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function withNextParam(path: string, next: string): string {
  const safeNext = safeNextPath(next);
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}next=${encodeURIComponent(safeNext)}`;
}

export function isAllowedAuthHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  return (
    ALLOWED_HOSTS.has(host) ||
    /^[a-z0-9-]+-skjoy22-gmailcoms-projects\.vercel\.app$/.test(host)
  );
}

export function authOriginFromHeaders(headers: Headers): string {
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = forwardedHost || headers.get("host")?.trim() || "";
  const forwardedProto = headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  try {
    const parsed = new URL(`https://${hostHeader}`);
    if (isAllowedAuthHost(parsed.hostname)) {
      const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
      const protocol = isLocal && forwardedProto === "http" ? "http:" : "https:";
      return `${protocol}//${parsed.host}`;
    }
  } catch {
    // Fall through to configured production origin.
  }

  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (isAllowedAuthHost(parsed.hostname)) return parsed.origin;
    } catch {
      // Ignore invalid deployment configuration.
    }
  }
  return "https://ajax-liard.vercel.app";
}

export type PasswordResetValidation =
  | { ok: true }
  | { ok: false; code: "too_short" | "too_long" | "mismatch" };

export function validateNewPassword(
  password: string,
  confirmation: string
): PasswordResetValidation {
  if (password.length < 8) return { ok: false, code: "too_short" };
  if (password.length > 128) return { ok: false, code: "too_long" };
  if (password !== confirmation) return { ok: false, code: "mismatch" };
  return { ok: true };
}
