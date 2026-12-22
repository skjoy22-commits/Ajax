import { decryptSecret, encryptSecret } from "@/lib/secret-crypto";
import {
  composeCaption, humanProviderError, isOwnSocialAsset, linkedinScopes, metaScopes,
  normalizeHashtags, oauthRedirectUri, providerCreateOutcome, validateSocialPost,
  type SocialAssetInput, type SocialPlatform,
} from "@/lib/social";

type Json = Record<string, unknown>;
const META_VERSION = process.env.META_GRAPH_API_VERSION?.trim() || "v26.0";
const LINKEDIN_VERSION = process.env.LINKEDIN_API_VERSION?.trim() || "202610";

export interface PendingAccount {
  platform: SocialPlatform;
  provider_account_id: string;
  provider_user_id: string | null;
  account_type: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  profile_url: string | null;
  scopes: string[];
  token_expires_at: string | null;
  refresh_expires_at: string | null;
  encrypted_access_token: string;
  encrypted_refresh_token: string | null;
  metadata: Json;
}

function strictDecrypt(value: string | null | undefined): string | null {
  if (!value?.startsWith("v1.")) return null;
  return decryptSecret(value);
}
function mustEncrypt(value: string): string {
  const encrypted = encryptSecret(value);
  if (!encrypted) throw new Error("Secret encryption is not configured.");
  return encrypted;
}
async function fetchJson(url: string, init: RequestInit = {}): Promise<{ status: number; body: Json; headers: Headers }> {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(45_000) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { message: text.slice(0, 500) }; }
  return { status: response.status, body, headers: response.headers };
}
function form(values: Record<string, string>) {
  return new URLSearchParams(values);
}
function expiryIso(seconds: unknown): string | null {
  const n = Number(seconds);
  return Number.isFinite(n) && n > 0 ? new Date(Date.now() + n * 1000).toISOString() : null;
}

export function metaAuthorizeUrl(state: string) {
  const configId = process.env.META_FB_LOGIN_CONFIG_ID?.trim() || process.env.META_IG_UNIFIED_CONFIG_ID?.trim();
  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID!.trim(),
    redirect_uri: oauthRedirectUri("meta"),
    state,
    response_type: "code",
    ...(configId ? { config_id: configId } : { scope: metaScopes().join(",") }),
  });
  return `https://www.facebook.com/${META_VERSION}/dialog/oauth?${params}`;
}

export function linkedinAuthorizeUrl(state: string, _challenge?: string) {
  const org = process.env.LINKEDIN_ORGANIZATION_ACCESS?.trim().toLowerCase() === "true"
    && process.env.LINKEDIN_ORG_CLIENT_ID?.trim();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: (org ? process.env.LINKEDIN_ORG_CLIENT_ID! : process.env.LINKEDIN_CLIENT_ID!).trim(),
    redirect_uri: oauthRedirectUri("linkedin"),
    state,
    scope: linkedinScopes().join(" "),
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${params}`;
}

export async function exchangeMetaCode(code: string): Promise<PendingAccount[]> {
  const appId = process.env.META_APP_ID!.trim();
  const appSecret = process.env.META_APP_SECRET!.trim();
  const short = await fetchJson(`https://graph.facebook.com/${META_VERSION}/oauth/access_token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ client_id: appId, client_secret: appSecret, redirect_uri: oauthRedirectUri("meta"), code }),
  });
  if (short.status >= 400 || typeof short.body.access_token !== "string") {
    throw new Error(humanProviderError("facebook", short.status, short.body).message);
  }
  // Exchange for a long-lived user token. Page tokens derived from it do not
  // have the short user-token lifetime in normal Page publishing flows.
  const long = await fetchJson(`https://graph.facebook.com/${META_VERSION}/oauth/access_token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({
      grant_type: "fb_exchange_token", client_id: appId, client_secret: appSecret,
      fb_exchange_token: short.body.access_token,
    }),
  });
  const userToken = typeof long.body.access_token === "string" ? long.body.access_token : short.body.access_token;
  const userExpiry = expiryIso(long.body.expires_in ?? short.body.expires_in);

  const me = await fetchJson(`https://graph.facebook.com/${META_VERSION}/me?fields=id,name`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  const providerUserId = typeof me.body.id === "string" ? me.body.id : null;
  const pages = await fetchJson(
    `https://graph.facebook.com/${META_VERSION}/me/accounts?fields=id,name,username,access_token,picture{url},link,instagram_business_account{id,username,name,profile_picture_url}&limit=100`,
    { headers: { Authorization: `Bearer ${userToken}` } }
  );
  if (pages.status >= 400) throw new Error(humanProviderError("facebook", pages.status, pages.body).message);
  const data = Array.isArray(pages.body.data) ? pages.body.data as Json[] : [];
  const accounts: PendingAccount[] = [];
  for (const page of data) {
    const pageId = String(page.id ?? "");
    const pageToken = String(page.access_token ?? "");
    if (!pageId || !pageToken) continue;
    const picture = page.picture as Json | undefined;
    const pictureData = picture?.data as Json | undefined;
    accounts.push({
      platform: "facebook", provider_account_id: pageId, provider_user_id: providerUserId,
      account_type: "facebook_page", display_name: String(page.name ?? "Facebook Page"),
      username: typeof page.username === "string" ? page.username : null,
      avatar_url: typeof pictureData?.url === "string" ? pictureData.url : null,
      profile_url: typeof page.link === "string" ? page.link : `https://www.facebook.com/${pageId}`,
      scopes: metaScopes(), token_expires_at: null, refresh_expires_at: userExpiry,
      encrypted_access_token: mustEncrypt(pageToken), encrypted_refresh_token: mustEncrypt(userToken),
      metadata: { page_id: pageId },
    });
    const ig = page.instagram_business_account as Json | undefined;
    if (ig?.id) {
      accounts.push({
        platform: "instagram", provider_account_id: String(ig.id), provider_user_id: providerUserId,
        account_type: "instagram_professional",
        display_name: String(ig.name ?? ig.username ?? "Instagram"),
        username: typeof ig.username === "string" ? ig.username : null,
        avatar_url: typeof ig.profile_picture_url === "string" ? ig.profile_picture_url : null,
        profile_url: ig.username ? `https://www.instagram.com/${ig.username}` : null,
        scopes: metaScopes(), token_expires_at: null, refresh_expires_at: userExpiry,
        encrypted_access_token: mustEncrypt(pageToken), encrypted_refresh_token: mustEncrypt(userToken),
        metadata: { page_id: pageId, instagram_id: String(ig.id) },
      });
    }
  }
  return accounts;
}

export async function exchangeLinkedInCode(code: string, _verifier?: string): Promise<PendingAccount[]> {
  const token = await fetchJson("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({
      grant_type: "authorization_code", code, redirect_uri: oauthRedirectUri("linkedin"),
      client_id: (process.env.LINKEDIN_ORGANIZATION_ACCESS?.trim().toLowerCase() === "true" && process.env.LINKEDIN_ORG_CLIENT_ID?.trim()
        ? process.env.LINKEDIN_ORG_CLIENT_ID! : process.env.LINKEDIN_CLIENT_ID!).trim(),
      client_secret: (process.env.LINKEDIN_ORGANIZATION_ACCESS?.trim().toLowerCase() === "true" && process.env.LINKEDIN_ORG_CLIENT_SECRET?.trim()
        ? process.env.LINKEDIN_ORG_CLIENT_SECRET! : process.env.LINKEDIN_CLIENT_SECRET!).trim(),
    }),
  });
  if (token.status >= 400 || typeof token.body.access_token !== "string") {
    throw new Error(humanProviderError("linkedin", token.status, token.body).message);
  }
  const accessToken = token.body.access_token;
  const refreshToken = typeof token.body.refresh_token === "string" ? token.body.refresh_token : null;
  const headers = { Authorization: `Bearer ${accessToken}`, "LinkedIn-Version": LINKEDIN_VERSION, "X-Restli-Protocol-Version": "2.0.0" };
  const me = await fetchJson("https://api.linkedin.com/v2/userinfo", { headers });
  if (me.status >= 400 || typeof me.body.sub !== "string") {
    throw new Error(humanProviderError("linkedin", me.status, me.body).message);
  }
  const personId = me.body.sub;
  const accounts: PendingAccount[] = [{
    platform: "linkedin", provider_account_id: `urn:li:person:${personId}`, provider_user_id: personId,
    account_type: "linkedin_person", display_name: String(me.body.name ?? "LinkedIn profile"),
    username: null, avatar_url: typeof me.body.picture === "string" ? me.body.picture : null,
    profile_url: "https://www.linkedin.com/feed/", scopes: linkedinScopes(),
    token_expires_at: expiryIso(token.body.expires_in),
    refresh_expires_at: expiryIso(token.body.refresh_token_expires_in),
    encrypted_access_token: mustEncrypt(accessToken),
    encrypted_refresh_token: refreshToken ? mustEncrypt(refreshToken) : null,
    metadata: { author_urn: `urn:li:person:${personId}` },
  }];
  if (process.env.LINKEDIN_ORGANIZATION_ACCESS?.trim().toLowerCase() === "true") {
    const orgs = await fetchJson(
      "https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED&projection=(elements*(organization~(id,localizedName,vanityName,logoV2(original~:playableStreams))))",
      { headers }
    );
    const elements = Array.isArray(orgs.body.elements) ? orgs.body.elements as Json[] : [];
    for (const element of elements) {
      const org = element["organization~"] as Json | undefined;
      if (!org?.id) continue;
      const urn = `urn:li:organization:${org.id}`;
      accounts.push({
        platform: "linkedin", provider_account_id: urn, provider_user_id: personId,
        account_type: "linkedin_organization", display_name: String(org.localizedName ?? "LinkedIn Page"),
        username: typeof org.vanityName === "string" ? org.vanityName : null,
        avatar_url: null,
        profile_url: org.vanityName ? `https://www.linkedin.com/company/${org.vanityName}` : null,
        scopes: linkedinScopes(), token_expires_at: expiryIso(token.body.expires_in),
        refresh_expires_at: expiryIso(token.body.refresh_token_expires_in),
        encrypted_access_token: mustEncrypt(accessToken),
        encrypted_refresh_token: refreshToken ? mustEncrypt(refreshToken) : null,
        metadata: { author_urn: urn },
      });
    }
  }
  return accounts;
}

export interface ClaimedTarget {
  target_id: string; post_id: string; merchant_id: string; attempt_no: number;
  lease_token: string;
  platform: SocialPlatform; caption: string; link_url: string | null; hashtags: string[];
  title: string; connection_id: string; provider_account_id: string; account_type: string;
  encrypted_access_token: string; encrypted_refresh_token: string | null;
  assets: SocialAssetInput[];
}

export interface PublishResult {
  success: boolean; providerPostId?: string; providerPostUrl?: string; containerId?: string;
  errorCode?: string; errorMessage?: string; retryable?: boolean;
}

async function metaPost(path: string, token: string, values: Record<string, string>) {
  return fetchJson(`https://graph.facebook.com/${META_VERSION}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Bearer ${token}` },
    body: form(values),
  });
}
async function metaGet(path: string, token: string) {
  return fetchJson(`https://graph.facebook.com/${META_VERSION}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

async function publishFacebook(target: ClaimedTarget, token: string, caption: string): Promise<PublishResult> {
  const pageId = target.provider_account_id;
  const assets = target.assets;
  let result: { status: number; body: Json };
  if (assets.length === 1 && assets[0].media_type === "video") {
    result = await metaPost(`${pageId}/videos`, token, { file_url: assets[0].public_url, description: caption });
  } else if (assets.length === 1 && assets[0].media_type === "image") {
    result = await metaPost(`${pageId}/photos`, token, { url: assets[0].public_url, caption });
  } else if (assets.length > 1) {
    const mediaIds: string[] = [];
    for (const asset of assets) {
      const upload = await metaPost(`${pageId}/photos`, token, { url: asset.public_url, published: "false" });
      if (upload.status >= 400 || typeof upload.body.id !== "string") {
        const err = humanProviderError("facebook", upload.status, upload.body);
        return { success: false, errorCode: err.code, errorMessage: err.message, retryable: err.retryable };
      }
      mediaIds.push(upload.body.id);
    }
    result = await metaPost(`${pageId}/feed`, token, {
      message: caption,
      attached_media: JSON.stringify(mediaIds.map((id) => ({ media_fbid: id }))),
      ...(target.link_url ? { link: target.link_url } : {}),
    });
  } else {
    result = await metaPost(`${pageId}/feed`, token, {
      message: caption, ...(target.link_url ? { link: target.link_url } : {}),
    });
  }
  if (result.status >= 400) {
    const err = providerCreateOutcome("facebook", result.status, result.body);
    return { success: false, errorCode: err.code, errorMessage: err.message, retryable: err.retryable };
  }
  const id = String(result.body.post_id ?? result.body.id ?? "");
  if (!id) return { success: false, errorCode: "outcome_unknown", errorMessage: "Facebook did not return a post id. Check the Page before retrying.", retryable: false };
  return { success: true, providerPostId: id, providerPostUrl: id ? `https://www.facebook.com/${id}` : undefined };
}

async function instagramContainer(igId: string, token: string, values: Record<string, string>) {
  return metaPost(`${igId}/media`, token, values);
}
async function waitInstagramContainer(containerId: string, token: string, attempts = 36) {
  for (let i = 0; i < attempts; i++) {
    const status = await metaGet(`${containerId}?fields=status_code,status`, token);
    const code = String(status.body.status_code ?? "");
    if (code === "FINISHED") return { ok: true, status };
    if (code === "ERROR" || code === "EXPIRED") return { ok: false, status };
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  return { ok: false, status: { status: 408, body: { message: "Instagram media processing timed out." } } };
}

async function publishInstagram(target: ClaimedTarget, token: string, caption: string): Promise<PublishResult> {
  const igId = target.provider_account_id;
  const assets = target.assets;
  let containerId = "";
  if (assets.length > 1) {
    const children: string[] = [];
    for (const asset of assets) {
      const child = await instagramContainer(igId, token, asset.media_type === "video"
        ? { media_type: "VIDEO", video_url: asset.public_url, is_carousel_item: "true" }
        : { image_url: asset.public_url, is_carousel_item: "true" });
      if (child.status >= 400 || typeof child.body.id !== "string") {
        const err = humanProviderError("instagram", child.status, child.body);
        return { success: false, errorCode: err.code, errorMessage: err.message, retryable: err.retryable };
      }
      children.push(child.body.id);
    }
    const childReady = await Promise.all(children.map((id) => waitInstagramContainer(id, token, 24)));
    const failedChild = childReady.find((r) => !r.ok);
    if (failedChild) {
      const err = humanProviderError("instagram", failedChild.status.status, failedChild.status.body);
      return { success: false, errorCode: err.code, errorMessage: `Carousel item failed: ${err.message}`, retryable: true };
    }
    const parent = await instagramContainer(igId, token, {
      media_type: "CAROUSEL", children: children.join(","), caption,
    });
    if (parent.status >= 400 || typeof parent.body.id !== "string") {
      const err = humanProviderError("instagram", parent.status, parent.body);
      return { success: false, errorCode: err.code, errorMessage: err.message, retryable: err.retryable };
    }
    containerId = parent.body.id;
  } else {
    const asset = assets[0];
    const created = await instagramContainer(igId, token, asset.media_type === "video"
      ? { media_type: "REELS", video_url: asset.public_url, caption, share_to_feed: "true" }
      : { image_url: asset.public_url, caption });
    if (created.status >= 400 || typeof created.body.id !== "string") {
      const err = humanProviderError("instagram", created.status, created.body);
      return { success: false, errorCode: err.code, errorMessage: err.message, retryable: err.retryable };
    }
    containerId = created.body.id;
  }
  const ready = await waitInstagramContainer(containerId, token);
  if (!ready.ok) {
    const err = humanProviderError("instagram", ready.status.status, ready.status.body);
    return { success: false, containerId, errorCode: err.code, errorMessage: err.message, retryable: true };
  }
  const published = await metaPost(`${igId}/media_publish`, token, { creation_id: containerId });
  if (published.status >= 400 || typeof published.body.id !== "string") {
    const err = providerCreateOutcome("instagram", published.status, published.body);
    return { success: false, containerId, errorCode: err.code, errorMessage: err.message, retryable: err.retryable };
  }
  const permalink = await metaGet(`${published.body.id}?fields=permalink`, token);
  return {
    success: true, containerId, providerPostId: published.body.id,
    providerPostUrl: typeof permalink.body.permalink === "string" ? permalink.body.permalink : undefined,
  };
}

function linkedinHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`, "Content-Type": "application/json",
    "LinkedIn-Version": LINKEDIN_VERSION, "X-Restli-Protocol-Version": "2.0.0",
  };
}

/**
 * Fetch an already-validated own-bucket media URL with hard caps: no
 * redirects, content-type must match the stored mime, and the body is
 * size-capped while streaming (never an arbitrary URL: see isOwnSocialAsset).
 */
async function fetchValidatedMedia(asset: SocialAssetInput): Promise<Buffer> {
  const cap = Math.min(100 * 1024 * 1024, asset.size_bytes && asset.size_bytes > 0 ? asset.size_bytes : 100 * 1024 * 1024);
  const response = await fetch(asset.public_url, {
    redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(60_000),
  });
  if (response.status >= 300 && response.status < 400) throw new Error("Media URL redirected; refusing to follow.");
  if (!response.ok || !response.body) throw new Error("Could not read the uploaded media file.");
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (contentType !== asset.mime_type) throw new Error("Media content type does not match the uploaded file.");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > cap) throw new Error("Media file exceeds the size limit.");
  const chunks: Buffer[] = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) { await reader.cancel().catch(() => undefined); throw new Error("Media file exceeds the size limit."); }
    chunks.push(Buffer.from(value));
  }
  const bytes = Buffer.concat(chunks);
  if (asset.size_bytes && bytes.length !== asset.size_bytes) {
    throw new Error("Media size does not match the uploaded file.");
  }
  return bytes;
}

async function linkedinUpload(author: string, token: string, asset: SocialAssetInput): Promise<string> {
  const kind = asset.media_type === "video" ? "videos" : asset.media_type === "document" ? "documents" : "images";
  const bytes = await fetchValidatedMedia(asset);
  const init = await fetchJson(`https://api.linkedin.com/rest/${kind}?action=initializeUpload`, {
    method: "POST", headers: linkedinHeaders(token),
    body: JSON.stringify({
      initializeUploadRequest: asset.media_type === "video"
        ? { owner: author, fileSizeBytes: bytes.length, uploadCaptions: false, uploadThumbnail: false }
        : { owner: author },
    }),
  });
  const value = init.body.value as Json | undefined;
  const urnKey = kind.slice(0, -1);
  if (init.status >= 400 || typeof value?.[urnKey] !== "string") {
    const err = humanProviderError("linkedin", init.status, init.body);
    throw Object.assign(new Error(err.message), { code: err.code, retryable: err.retryable });
  }
  const urn = String(value[urnKey]);

  if (asset.media_type === "video") {
    const instructions = Array.isArray(value.uploadInstructions) ? value.uploadInstructions as Json[] : [];
    if (!instructions.length) throw new Error("LinkedIn did not return video upload instructions.");
    const partIds: string[] = [];
    for (const instruction of instructions) {
      const uploadUrl = String(instruction.uploadUrl ?? "");
      const first = Number(instruction.firstByte ?? 0);
      const last = Number(instruction.lastByte ?? bytes.length - 1);
      if (!uploadUrl.startsWith("https://") || first < 0 || last < first || last >= bytes.length) {
        throw new Error("LinkedIn returned an invalid video upload chunk.");
      }
      const upload = await fetch(uploadUrl, {
        method: "PUT", redirect: "manual",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": asset.mime_type },
        body: new Uint8Array(bytes.subarray(first, last + 1)), signal: AbortSignal.timeout(120_000),
      });
      if (!upload.ok) throw new Error(`LinkedIn video chunk upload failed (${upload.status}).`);
      const etag = (upload.headers.get("etag") ?? "").replace(/^"|"$/g, "");
      if (!etag) throw new Error("LinkedIn video chunk did not return an ETag.");
      partIds.push(etag);
    }
    const finalize = await fetchJson("https://api.linkedin.com/rest/videos?action=finalizeUpload", {
      method: "POST", headers: linkedinHeaders(token),
      body: JSON.stringify({
        finalizeUploadRequest: {
          video: urn,
          uploadToken: typeof value.uploadToken === "string" ? value.uploadToken : "",
          uploadedPartIds: partIds,
        },
      }),
    });
    if (finalize.status >= 400) {
      const err = humanProviderError("linkedin", finalize.status, finalize.body);
      throw Object.assign(new Error(err.message), { code: err.code, retryable: err.retryable });
    }
    // Poll until LinkedIn finishes processing before creating the post.
    for (let i = 0; i < 24; i++) {
      const status = await fetchJson(
        `https://api.linkedin.com/rest/videos/${encodeURIComponent(urn)}`,
        { headers: linkedinHeaders(token) }
      );
      const state = String(status.body.status ?? "");
      if (state === "AVAILABLE") return urn;
      if (state === "PROCESSING_FAILED" || state === "ERROR") {
        throw new Error("LinkedIn could not process this video. Check the MP4 file and retry.");
      }
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    throw Object.assign(new Error("LinkedIn video is still processing. Ajax will retry."), {
      code: "provider_unavailable", retryable: true,
    });
  }

  const uploadUrl = typeof value.uploadUrl === "string" ? value.uploadUrl : "";
  if (!uploadUrl.startsWith("https://")) throw new Error("LinkedIn did not return an upload URL.");
  const upload = await fetch(uploadUrl, {
    method: "PUT", redirect: "manual",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": asset.mime_type },
    body: new Uint8Array(bytes), signal: AbortSignal.timeout(120_000),
  });
  if (!upload.ok) throw new Error(`LinkedIn media upload failed (${upload.status}).`);
  return urn;
}

async function publishLinkedIn(target: ClaimedTarget, token: string, caption: string): Promise<PublishResult> {
  const author = target.provider_account_id;
  let content: Json | undefined;
  try {
    if (target.assets.length === 1) {
      const mediaId = await linkedinUpload(author, token, target.assets[0]);
      content = { media: { id: mediaId, title: target.title || target.assets[0].file_name || "Ajax post" } };
    } else if (target.assets.length > 1) {
      const images = [];
      for (const asset of target.assets) {
        if (asset.media_type !== "image") throw new Error("LinkedIn multi-media posts support images only.");
        images.push({ id: await linkedinUpload(author, token, asset), altText: target.title || "Ajax image" });
      }
      content = { multiImage: { images } };
    } else if (target.link_url) {
      content = { article: { source: target.link_url, title: target.title || "Link", description: caption.slice(0, 400) } };
    }
  } catch (error) {
    const e = error as Error & { code?: string; retryable?: boolean };
    return { success: false, errorCode: e.code ?? "media_upload_failed", errorMessage: e.message, retryable: Boolean(e.retryable) };
  }
  const result = await fetchJson("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`, "Content-Type": "application/json",
      "LinkedIn-Version": LINKEDIN_VERSION, "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      author, commentary: caption, visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(content ? { content } : {}),
      lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false,
    }),
  });
  if (result.status >= 400) {
    const err = providerCreateOutcome("linkedin", result.status, result.body);
    return { success: false, errorCode: err.code, errorMessage: err.message, retryable: err.retryable };
  }
  const id = result.headers.get("x-restli-id") || String(result.body.id ?? "");
  if (!id) return { success: false, errorCode: "outcome_unknown", errorMessage: "LinkedIn did not return a post id. Check LinkedIn before retrying.", retryable: false };
  return { success: true, providerPostId: id, providerPostUrl: id ? `https://www.linkedin.com/feed/update/${encodeURIComponent(id)}` : undefined };
}

export async function publishClaimedTarget(target: ClaimedTarget): Promise<PublishResult> {
  const token = strictDecrypt(target.encrypted_access_token);
  if (!token) return { success: false, errorCode: "token_expired", errorMessage: "Connection token could not be decrypted. Reconnect the account.", retryable: false };
  const hashtags = normalizeHashtags(target.hashtags);
  const caption = composeCaption(target.caption, hashtags, target.platform === "instagram" ? null : target.link_url);
  const validation = validateSocialPost(target.platform, {
    caption: target.caption, linkUrl: target.link_url, hashtags, assets: target.assets,
  });
  if (validation.length) return { success: false, errorCode: "validation_failed", errorMessage: validation.join(" "), retryable: false };
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (target.assets.some((asset) => !isOwnSocialAsset(asset, target.merchant_id, supabaseUrl))) {
    return {
      success: false, errorCode: "validation_failed", retryable: false,
      errorMessage: "Media must be uploaded to Ajax for this business. Remove external media URLs and upload the file instead.",
    };
  }
  try {
    if (target.platform === "facebook") return await publishFacebook(target, token, caption);
    if (target.platform === "instagram") return await publishInstagram(target, token, caption);
    return await publishLinkedIn(target, token, caption);
  } catch (error) {
    // A network failure after the provider request may have an unknown
    // outcome. Do not blindly auto-retry and risk a duplicate public post.
    return {
      success: false, errorCode: "outcome_unknown",
      errorMessage: `Publishing outcome could not be confirmed: ${error instanceof Error ? error.message : "network error"}. Check the account before retrying.`,
      retryable: false,
    };
  }
}

export async function refreshConnectionToken(row: Json): Promise<{ encryptedAccess: string; encryptedRefresh: string | null; tokenExpiresAt: string | null; refreshExpiresAt: string | null } | null> {
  const platform = String(row.platform);
  const access = strictDecrypt(String(row.encrypted_access_token ?? ""));
  const refresh = strictDecrypt(String(row.encrypted_refresh_token ?? ""));
  if (platform === "facebook" || platform === "instagram") {
    if (!refresh || !process.env.META_APP_ID || !process.env.META_APP_SECRET) return null;
    const result = await fetchJson(`https://graph.facebook.com/${META_VERSION}/oauth/access_token`, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form({
        grant_type: "fb_exchange_token", client_id: process.env.META_APP_ID.trim(),
        client_secret: process.env.META_APP_SECRET.trim(), fb_exchange_token: refresh,
      }),
    });
    if (result.status >= 400 || typeof result.body.access_token !== "string") return null;
    // Page tokens remain the publishing token; refresh the stored user token
    // used for future Page-token recovery/reconnect checks.
    return {
      encryptedAccess: mustEncrypt(access ?? result.body.access_token),
      encryptedRefresh: mustEncrypt(result.body.access_token),
      tokenExpiresAt: null, refreshExpiresAt: expiryIso(result.body.expires_in),
    };
  }
  if (platform === "linkedin" && refresh && process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET) {
    const result = await fetchJson("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form({
        grant_type: "refresh_token", refresh_token: refresh,
        client_id: process.env.LINKEDIN_CLIENT_ID.trim(), client_secret: process.env.LINKEDIN_CLIENT_SECRET.trim(),
      }),
    });
    if (result.status >= 400 || typeof result.body.access_token !== "string") return null;
    return {
      encryptedAccess: mustEncrypt(result.body.access_token),
      encryptedRefresh: typeof result.body.refresh_token === "string" ? mustEncrypt(result.body.refresh_token) : null,
      tokenExpiresAt: expiryIso(result.body.expires_in),
      refreshExpiresAt: expiryIso(result.body.refresh_token_expires_in),
    };
  }
  return null;
}


type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/**
 * Publish one claimed target while heartbeating its lease, then complete it
 * with attempt + lease-token ownership. Returns a result row; complete-RPC
 * failure is surfaced (never silent success) — the lease will expire and the
 * target can be reclaimed, but the caller must report it.
 */
export async function runClaimedTarget(supabase: RpcClient, secret: string, target: ClaimedTarget) {
  const heartbeat = setInterval(() => {
    void supabase.rpc("social_heartbeat_target", {
      p_secret: secret, p_target_id: target.target_id, p_lease_token: target.lease_token,
    });
  }, 60_000);
  let result: PublishResult;
  try {
    result = await publishClaimedTarget(target);
  } finally {
    clearInterval(heartbeat);
  }
  const { data, error } = await supabase.rpc("social_complete_target", {
    p_secret: secret, p_target_id: target.target_id, p_attempt_no: target.attempt_no,
    p_lease_token: target.lease_token, p_success: result.success,
    p_provider_post_id: result.providerPostId ?? null,
    p_provider_post_url: result.providerPostUrl ?? null,
    p_provider_container_id: result.containerId ?? null,
    p_error_code: result.errorCode ?? null, p_error_message: result.errorMessage ?? null,
    p_retryable: Boolean(result.retryable),
  });
  return {
    platform: target.platform, success: result.success,
    error: result.errorMessage ?? null, errorCode: result.errorCode ?? null,
    postStatus: (data as string | null) ?? null,
    completeError: error?.message ?? null,
  };
}
