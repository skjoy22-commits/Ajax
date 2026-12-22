import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

export const SOCIAL_PLATFORMS = ["facebook", "instagram", "linkedin"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type OAuthPlatform = "meta" | "linkedin";

export interface SocialAssetInput {
  storage_path?: string;
  public_url: string;
  media_type: "image" | "video" | "document";
  mime_type: string;
  file_name?: string;
  size_bytes?: number;
}

export interface SocialPostInput {
  caption: string;
  linkUrl?: string | null;
  hashtags?: string[];
  assets?: SocialAssetInput[];
}

export const PLATFORM_LIMITS: Record<SocialPlatform, { caption: number; hashtags: number; assets: number }> = {
  facebook: { caption: 63206, hashtags: 30, assets: 10 },
  instagram: { caption: 2200, hashtags: 30, assets: 10 },
  linkedin: { caption: 3000, hashtags: 30, assets: 9 },
};

/** Canonical base64 for exactly 32 bytes (AES-256 key). */
export function isValidEncryptionKey(raw: string | undefined | null): boolean {
  const value = raw?.trim() ?? "";
  if (!value || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  try {
    const key = Buffer.from(value, "base64");
    return key.length === 32 && key.toString("base64") === value;
  } catch { return false; }
}

export function socialSetup(env: Record<string, string | undefined> = process.env) {
  return {
    meta: Boolean(env.META_APP_ID?.trim() && env.META_APP_SECRET?.trim()),
    linkedin: Boolean(env.LINKEDIN_CLIENT_ID?.trim() && env.LINKEDIN_CLIENT_SECRET?.trim()),
    encryption: isValidEncryptionKey(env.AJAX_SECRET_ENCRYPTION_KEY),
    scheduler: Boolean(env.CRON_SECRET?.trim() && env.CRON_SECRET.trim().length >= 32),
  };
}

export const SOCIAL_MEDIA_MIME_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "video/mp4", "video/quicktime", "video/webm", "application/pdf",
] as const;

/** Canonical public URL for an own-bucket social media file, or null. */
export function socialMediaPublicUrl(supabaseUrl: string | undefined | null, storagePath: string): string | null {
  const base = supabaseUrl?.trim().replace(/\/+$/, "");
  if (!base || !/^https:\/\//i.test(base)) return null;
  return `${base}/storage/v1/object/public/social-media/${storagePath}`;
}

/**
 * An asset is publishable only if it is this merchant's uploaded file in the
 * social-media bucket and the URL is exactly that file's public URL. This is
 * the SSRF boundary: external/arbitrary URLs are never fetched or handed to
 * providers.
 */
export function isOwnSocialAsset(
  asset: SocialAssetInput, merchantId: string, supabaseUrl: string | undefined | null
): boolean {
  const path = asset.storage_path ?? "";
  if (!path.startsWith(`${merchantId}/`)) return false;
  const file = path.slice(merchantId.length + 1);
  if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.[a-z0-9]{2,5}$/.test(file)) return false;
  if (!(SOCIAL_MEDIA_MIME_TYPES as readonly string[]).includes(asset.mime_type)) return false;
  if ((asset.size_bytes ?? 0) <= 0 || (asset.size_bytes ?? 0) > 100 * 1024 * 1024) return false;
  return asset.public_url === socialMediaPublicUrl(supabaseUrl, path);
}

/** Magic-byte check so a renamed file cannot masquerade as allowed media. */
export function mediaMagicMatches(mimeType: string, bytes: Uint8Array): boolean {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const ascii = (offset: number, text: string) =>
    [...text].every((c, i) => bytes[offset + i] === c.charCodeAt(0));
  switch (mimeType) {
    case "image/jpeg": return starts(0xff, 0xd8, 0xff);
    case "image/png": return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/gif": return ascii(0, "GIF8");
    case "image/webp": return ascii(0, "RIFF") && ascii(8, "WEBP");
    case "application/pdf": return ascii(0, "%PDF-");
    case "video/webm": return starts(0x1a, 0x45, 0xdf, 0xa3);
    case "video/mp4":
    case "video/quicktime": return ascii(4, "ftyp");
    default: return false;
  }
}

/** Meta signed_request freshness (issued_at is epoch seconds). */
export function isFreshIssuedAt(issuedAt: unknown, nowMs = Date.now(), maxAgeSeconds = 24 * 3600): boolean {
  const seconds = typeof issuedAt === "number" ? issuedAt : Number(issuedAt);
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  const age = nowMs / 1000 - seconds;
  return age >= -300 && age <= maxAgeSeconds;
}

/**
 * A 5xx from a provider *create-post* endpoint may still have created the
 * post, so it is outcome-unknown and must not auto-retry (duplicate risk).
 */
export function providerCreateOutcome(
  platform: SocialPlatform, status: number, body: unknown
): { code: string; message: string; retryable: boolean } {
  if (status >= 500) {
    return {
      code: "outcome_unknown",
      message: `${platform} returned ${status} while creating the post. It may already be published; check the account before retrying.`,
      retryable: false,
    };
  }
  return humanProviderError(platform, status, body);
}

export function metaScopes() {
  return [
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_posts",
    "instagram_basic",
    "instagram_content_publish",
    "business_management",
  ];
}

export function linkedinScopes(env: Record<string, string | undefined> = process.env) {
  const scopes = ["openid", "profile", "w_member_social"];
  if (env.LINKEDIN_ORGANIZATION_ACCESS?.trim().toLowerCase() === "true") {
    scopes.push("r_organization_social", "w_organization_social", "rw_organization_admin");
  }
  return scopes;
}

export function oauthRedirectUri(platform: OAuthPlatform, env: Record<string, string | undefined> = process.env) {
  const base = (env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.socialpark.site").replace(/\/+$/, "");
  return `${base}/api/social/oauth/${platform}/callback`;
}

export function createOAuthState() {
  const state = randomBytes(32).toString("base64url");
  return { state, stateHash: hashOAuthState(state) };
}

export function hashOAuthState(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export function pkcePair() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function normalizeHashtags(values: readonly string[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of values ?? []) {
    for (const part of String(raw).split(/[\s,]+/)) {
      const tag = part.trim().replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "");
      if (tag && !out.some((x) => x.toLowerCase() === tag.toLowerCase())) out.push(tag.slice(0, 60));
      if (out.length >= 40) return out;
    }
  }
  return out;
}

export function composeCaption(caption: string, hashtags: readonly string[] = [], linkUrl?: string | null) {
  const parts = [caption.trim()];
  if (linkUrl?.trim()) parts.push(linkUrl.trim());
  if (hashtags.length) parts.push(hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" "));
  return parts.filter(Boolean).join("\n\n");
}

export function validateSocialPost(platform: SocialPlatform, input: SocialPostInput): string[] {
  const errors: string[] = [];
  const assets = input.assets ?? [];
  const hashtags = normalizeHashtags(input.hashtags);
  const composed = composeCaption(input.caption, hashtags, platform === "instagram" ? null : input.linkUrl);
  const limits = PLATFORM_LIMITS[platform];
  if (!composed && assets.length === 0) errors.push("Caption or media is required.");
  if (composed.length > limits.caption) errors.push(`${platform} caption exceeds ${limits.caption} characters.`);
  if (hashtags.length > limits.hashtags) errors.push(`${platform} allows at most ${limits.hashtags} hashtags.`);
  if (assets.length > limits.assets) errors.push(`${platform} allows at most ${limits.assets} media items.`);
  if (input.linkUrl && !/^https?:\/\/[^\s]+$/i.test(input.linkUrl)) errors.push("Link must be a valid http(s) URL.");
  for (const asset of assets) {
    if (!/^https:\/\//i.test(asset.public_url)) errors.push("Media URL must use HTTPS.");
    if ((asset.size_bytes ?? 0) > 100 * 1024 * 1024) errors.push("Media file exceeds 100 MB.");
    if (platform === "instagram" && asset.media_type === "document") errors.push("Instagram does not support document posts.");
    if (platform === "facebook" && asset.media_type === "document") errors.push("Facebook Page posts do not support document uploads here.");
    if (platform === "instagram" && asset.media_type === "image" && !["image/jpeg", "image/png"].includes(asset.mime_type)) {
      errors.push("Instagram images must be JPEG or PNG.");
    }
    if (asset.media_type === "video" && !["video/mp4", "video/quicktime", "video/webm"].includes(asset.mime_type)) {
      errors.push("Video must be MP4, MOV or WebM.");
    }
    if (platform === "linkedin" && asset.media_type === "video" && asset.mime_type !== "video/mp4") {
      errors.push("LinkedIn video must be MP4.");
    }
    if (platform === "instagram" && asset.media_type === "video" && asset.mime_type === "video/webm") {
      errors.push("Instagram video must be MP4 or MOV.");
    }
  }
  if (platform === "instagram" && assets.length === 0) errors.push("Instagram publishing requires an image or video.");
  if (assets.some((a) => a.media_type === "video") && assets.length > 1 && platform !== "instagram") {
    errors.push("Publish video as a single media item on this platform.");
  }
  return [...new Set(errors)];
}

export function dhakaLocalToIso(value: string): string | null {
  // datetime-local value interpreted in Asia/Dhaka (UTC+06:00, no DST).
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${withSeconds}+06:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isoToDhakaLocal(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function verifyMetaSignedRequest(signedRequest: string, appSecret: string): Record<string, unknown> | null {
  const [encodedSig, payload] = signedRequest.split(".");
  if (!encodedSig || !payload || !appSecret) return null;
  const digest = createHmac("sha256", appSecret).update(payload).digest();
  const provided = Buffer.from(encodedSig.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (provided.length !== digest.length || !timingSafeEqual(provided, digest)) return null;
  try {
    const json = Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const parsed = JSON.parse(json) as Record<string, unknown>;
    return parsed.algorithm === "HMAC-SHA256" ? parsed : null;
  } catch {
    return null;
  }
}

export function humanProviderError(platform: SocialPlatform, status: number, body: unknown): { code: string; message: string; retryable: boolean } {
  const raw = JSON.stringify(body ?? {}).slice(0, 2000);
  const lower = raw.toLowerCase();
  if (status === 401 || lower.includes("invalid access token") || lower.includes("token expired") || lower.includes("expired token")) {
    return { code: "token_expired", message: `${platform} connection expired. Reconnect the account.`, retryable: false };
  }
  if (status === 403 || lower.includes("permission") || lower.includes("not authorized") || lower.includes("insufficient")) {
    return { code: "permission_revoked", message: `${platform} permission is missing or revoked. Reconnect and approve publishing access.`, retryable: false };
  }
  if (status === 429 || lower.includes("rate limit") || lower.includes("too many")) {
    return { code: "rate_limited", message: `${platform} rate limit reached. Ajax will retry automatically.`, retryable: true };
  }
  if (status >= 500) return { code: "provider_unavailable", message: `${platform} is temporarily unavailable. Ajax will retry.`, retryable: true };
  let message = "";
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    const error = record.error as Record<string, unknown> | string | undefined;
    if (typeof error === "string") message = error;
    else if (error && typeof error.message === "string") message = error.message;
    else if (typeof record.message === "string") message = record.message;
  }
  return {
    code: `provider_${status || "error"}`,
    message: (message || `${platform} rejected the post. Check caption, media and account permissions.`).slice(0, 500),
    retryable: false,
  };
}
