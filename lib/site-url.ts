import { headers } from "next/headers";

/**
 * The deployment's public origin for customer-facing links (booking, enquiry,
 * QR codes). Priority: NEXT_PUBLIC_SITE_URL (canonical, e.g. after adding a
 * custom domain) → the incoming request's host (works on any Vercel domain
 * or localhost with zero config) → localhost fallback.
 */
export async function getBaseUrl(): Promise<string> {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, "");

  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  if (host) {
    const proto =
      h.get("x-forwarded-proto") ||
      (/^(localhost|127\.|0\.0\.0\.0)/.test(host) ? "http" : "https");
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}
