import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import {
  composeCaption, createOAuthState, dhakaLocalToIso, hashOAuthState, humanProviderError,
  isFreshIssuedAt, isOwnSocialAsset, isValidEncryptionKey, isoToDhakaLocal, linkedinScopes,
  mediaMagicMatches, normalizeHashtags, oauthRedirectUri, pkcePair, providerCreateOutcome,
  socialSetup, validateSocialPost, verifyMetaSignedRequest,
} from "@/lib/social";
import { canAccessModule } from "@/lib/rbac";

describe("social setup and OAuth helpers", () => {
  it("reports setup pending without platform credentials", () => {
    expect(socialSetup({})).toEqual({ meta: false, linkedin: false, encryption: false, scheduler: false });
    expect(socialSetup({
      META_APP_ID: "1", META_APP_SECRET: "s", LINKEDIN_CLIENT_ID: "2", LINKEDIN_CLIENT_SECRET: "s",
      AJAX_SECRET_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"), CRON_SECRET: "x".repeat(32),
    })).toEqual({ meta: true, linkedin: true, encryption: true, scheduler: true });
  });
  it("uses canonical www redirect URIs", () => {
    expect(oauthRedirectUri("meta", {})).toBe("https://www.socialpark.site/api/social/oauth/meta/callback");
    expect(oauthRedirectUri("linkedin", {})).toBe("https://www.socialpark.site/api/social/oauth/linkedin/callback");
  });
  it("hashes OAuth state and creates PKCE S256", () => {
    const { state, stateHash } = createOAuthState();
    expect(stateHash).toBe(hashOAuthState(state));
    expect(stateHash).toMatch(/^[0-9a-f]{64}$/);
    const { verifier, challenge } = pkcePair();
    expect(verifier.length).toBeGreaterThan(40);
    expect(challenge).not.toContain("=");
  });
  it("only requests LinkedIn organization scopes when approved access is enabled", () => {
    expect(linkedinScopes({})).not.toContain("w_organization_social");
    expect(linkedinScopes({ LINKEDIN_ORGANIZATION_ACCESS: "true" })).toContain("w_organization_social");
  });
  it("verifies Meta signed_request and rejects tampering", () => {
    const payload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: "123" })).toString("base64url");
    const sig = createHmac("sha256", "secret").update(payload).digest("base64url");
    expect(verifyMetaSignedRequest(`${sig}.${payload}`, "secret")?.user_id).toBe("123");
    expect(verifyMetaSignedRequest(`${sig}.${payload}x`, "secret")).toBeNull();
  });
});

describe("social validation and calendar time", () => {
  it("normalizes hashtags and composes captions", () => {
    expect(normalizeHashtags(["#Offer, dhaka #offer"])).toEqual(["Offer", "dhaka"]);
    expect(composeCaption("Hello", ["offer"], "https://example.com")).toContain("#offer");
  });
  it("enforces Instagram media and caption rules", () => {
    expect(validateSocialPost("instagram", { caption: "hi" })).toContain("Instagram publishing requires an image or video.");
    expect(validateSocialPost("instagram", {
      caption: "x".repeat(2201),
      assets: [{ public_url: "https://cdn.example/a.jpg", media_type: "image", mime_type: "image/jpeg" }],
    }).join(" ")).toContain("exceeds 2200");
  });
  it("allows Facebook text/link and LinkedIn document", () => {
    expect(validateSocialPost("facebook", { caption: "hi", linkUrl: "https://example.com" })).toEqual([]);
    expect(validateSocialPost("linkedin", {
      caption: "hi",
      assets: [{ public_url: "https://cdn.example/a.pdf", media_type: "document", mime_type: "application/pdf" }],
    })).toEqual([]);
  });
  it("converts Asia/Dhaka local schedule to UTC and back", () => {
    expect(dhakaLocalToIso("2026-12-23T19:30")).toBe("2026-12-23T13:30:00.000Z");
    expect(isoToDhakaLocal("2026-12-23T13:30:00.000Z")).toBe("2026-12-23T19:30");
  });
  it("humanizes provider errors and retryability", () => {
    expect(humanProviderError("facebook", 401, {})).toMatchObject({ code: "token_expired", retryable: false });
    expect(humanProviderError("instagram", 429, {})).toMatchObject({ code: "rate_limited", retryable: true });
    expect(humanProviderError("linkedin", 500, {})).toMatchObject({ code: "provider_unavailable", retryable: true });
  });
  it("limits social module to owner and manager", () => {
    expect(canAccessModule("owner", "social")).toBe(true);
    expect(canAccessModule("manager", "social")).toBe(true);
    expect(canAccessModule("receptionist", "social")).toBe(false);
    expect(canAccessModule("accountant", "social")).toBe(false);
  });
});

describe("social security audit regressions", () => {
  const merchant = "11111111-1111-4111-8111-111111111111";
  const path = `${merchant}/22222222-2222-4222-8222-222222222222.jpg`;
  const url = `https://proj.supabase.co/storage/v1/object/public/social-media/${path}`;
  const asset = { storage_path: path, public_url: url, media_type: "image" as const, mime_type: "image/jpeg", size_bytes: 1234 };

  it("requires a canonical 32-byte base64 encryption key", () => {
    expect(isValidEncryptionKey(Buffer.alloc(32, 1).toString("base64"))).toBe(true);
    expect(isValidEncryptionKey("k")).toBe(false);
    expect(isValidEncryptionKey(Buffer.alloc(16, 1).toString("base64"))).toBe(false);
    expect(isValidEncryptionKey(Buffer.alloc(32, 1).toString("base64") + "x")).toBe(false);
    expect(socialSetup({ AJAX_SECRET_ENCRYPTION_KEY: "not-a-key" }).encryption).toBe(false);
  });
  it("only accepts own-bucket merchant media (SSRF boundary)", () => {
    expect(isOwnSocialAsset(asset, merchant, "https://proj.supabase.co")).toBe(true);
    expect(isOwnSocialAsset({ ...asset, public_url: "https://169.254.169.254/latest/meta-data" }, merchant, "https://proj.supabase.co")).toBe(false);
    expect(isOwnSocialAsset({ ...asset, storage_path: `external/${path}` }, merchant, "https://proj.supabase.co")).toBe(false);
    expect(isOwnSocialAsset(asset, "33333333-3333-4333-8333-333333333333", "https://proj.supabase.co")).toBe(false);
    expect(isOwnSocialAsset({ ...asset, size_bytes: 0 }, merchant, "https://proj.supabase.co")).toBe(false);
    expect(isOwnSocialAsset({ ...asset, mime_type: "text/html" }, merchant, "https://proj.supabase.co")).toBe(false);
  });
  it("sniffs media magic bytes", () => {
    expect(mediaMagicMatches("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(mediaMagicMatches("image/jpeg", new TextEncoder().encode("<html>"))).toBe(false);
    expect(mediaMagicMatches("application/pdf", new TextEncoder().encode("%PDF-1.7"))).toBe(true);
    expect(mediaMagicMatches("video/mp4", new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70]))).toBe(true);
  });
  it("treats provider create-endpoint 5xx as outcome unknown, not retryable", () => {
    expect(providerCreateOutcome("facebook", 500, {})).toMatchObject({ code: "outcome_unknown", retryable: false });
    expect(providerCreateOutcome("instagram", 429, {})).toMatchObject({ code: "rate_limited", retryable: true });
    expect(validateSocialPost("linkedin", {
      caption: "hi",
      assets: [{ public_url: url, media_type: "video", mime_type: "video/webm" }],
    }).join(" ")).toContain("LinkedIn video must be MP4");
  });
  it("checks Meta signed_request issued_at freshness", () => {
    const now = 1_800_000_000_000;
    expect(isFreshIssuedAt(now / 1000 - 60, now)).toBe(true);
    expect(isFreshIssuedAt(now / 1000 - 25 * 3600, now)).toBe(false);
    expect(isFreshIssuedAt(undefined, now)).toBe(false);
    expect(isFreshIssuedAt(now / 1000 + 3600, now)).toBe(false);
  });
  it("migration 0026 secret-gates privileged RPCs and drops old signatures", () => {
    const sql = readFileSync("supabase/migrations/0026_social_publishing_security.sql", "utf8");
    for (const dropped of [
      "DROP FUNCTION IF EXISTS public.social_claim_targets(uuid,text,integer)",
      "DROP FUNCTION IF EXISTS public.social_complete_target(uuid,boolean,text,text,text,text,text,boolean,text)",
      "DROP FUNCTION IF EXISTS public.social_stage_pending_accounts(uuid,jsonb)",
      "DROP FUNCTION IF EXISTS public.social_get_connection_secret(uuid)",
      "DROP POLICY IF EXISTS social_media_public_read ON storage.objects",
    ]) expect(sql).toContain(dropped);
    expect(sql).not.toContain("CREATE POLICY social_media_public_read");
    // Claim/complete/update-token/delete-provider check the secret first.
    expect(sql.match(/social_scheduler_authorized\(p_secret\)/g)?.length).toBeGreaterThanOrEqual(8);
    expect(sql).toContain("lease_token");
    expect(sql).toContain("attempt lease not owned");
    expect(sql).toContain("Non-owner create/duplicate is pending only");
    expect(sql).toContain("social_max_channels");
    expect(sql).not.toMatch(/payments_enabled\s*=\s*true/);
  });
  it("server code never puts provider secrets in URLs or revokes whole-app permission", () => {
    const server = readFileSync("lib/social-server.ts", "utf8");
    expect(server).not.toContain("access_token=${");
    expect(server).not.toContain("revokeProviderToken");
    expect(server).toContain("fileSizeBytes");
    expect(server).toContain("uploadedPartIds");
    expect(server).toContain("finalizeUpload");
    const client = readFileSync("app/merchant/social/social-client.tsx", "utf8");
    expect(client).not.toContain("external/");
    const callbacks = readFileSync("lib/social-callbacks.ts", "utf8");
    expect(callbacks).toContain("isFreshIssuedAt");
    expect(readFileSync("app/privacy/page.tsx", "utf8")).toContain("mdjoynul@younkerit.com");
  });
});


describe("social setup guidance and contrast regressions", () => {
  it("explains admin setup before merchant Connect without invisible brass text", () => {
    const client = readFileSync("app/merchant/social/social-client.tsx", "utf8");
    const studio = readFileSync("components/social-setup-banner.tsx", "utf8");
    const admin = readFileSync("app/admin/integrations/page.tsx", "utf8");
    expect(client).toContain("আগে Ajax admin-কে Meta ও LinkedIn অ্যাপ চালু করতে হবে");
    expect(client).toContain("Connect কেন চালু হয়নি দেখুন");
    expect(client).toContain("/admin/integrations");
    expect(client).toContain("/merchant/support");
    expect(client).not.toContain("text-brass-100");
    expect(client).not.toContain("text-zinc-500");
    expect(studio).toContain("সরাসরি সোশ্যাল পোস্ট এখনো চালু হয়নি");
    expect(studio).not.toContain("text-brass-100");
    expect(admin).toContain("Merchant Connect বোতাম চালু করতে admin-এর পরের ধাপ");
    expect(admin).toContain("https://www.socialpark.site/api/social/oauth/meta/callback");
    expect(admin).toContain("https://www.socialpark.site/api/social/oauth/linkedin/callback");
  });
});
