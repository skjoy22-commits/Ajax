import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import {
  dhakaLocalToIso, isOwnSocialAsset, mediaMagicMatches, normalizeHashtags,
  socialMediaPublicUrl, validateSocialPost, type SocialAssetInput, type SocialPlatform,
} from "@/lib/social";
import { runClaimedTarget, type ClaimedTarget } from "@/lib/social-server";

export const maxDuration = 300;
const noStore = { "Cache-Control": "private, no-store" };

interface AssetBody {
  storage_path: string; public_url: string;
  media_type: "image" | "video" | "document"; mime_type: string;
  file_name?: string; size_bytes?: number;
}
interface Body {
  id?: string; title?: string; caption?: string; linkUrl?: string; hashtags?: string;
  scheduledLocal?: string; status?: "draft" | "scheduled" | "publish";
  approval?: "approved" | "pending";
  connectionIds?: string[];
  variants?: Partial<Record<SocialPlatform, string>>;
  assets?: AssetBody[];
}

type Access = NonNullable<Awaited<ReturnType<typeof getMerchantApiAccess>>>;

/**
 * Media must be this merchant's uploaded social-media file. The server
 * re-reads storage metadata (mime/size are authoritative, client claims are
 * ignored), rebuilds the canonical public URL, and sniffs magic bytes.
 * External URLs are rejected outright (SSRF boundary).
 */
async function validateAssets(
  access: Access, assets: AssetBody[]
): Promise<{ assets: SocialAssetInput[] } | { error: string }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const out: SocialAssetInput[] = [];
  for (const asset of assets) {
    const path = String(asset.storage_path ?? "");
    if (!path.startsWith(`${access.merchant.id}/`)) {
      return { error: "Media must be uploaded to Ajax for this business. External media URLs are not accepted." };
    }
    const fileName = path.slice(access.merchant.id.length + 1);
    const { data: listed, error } = await access.supabase.storage
      .from("social-media").list(access.merchant.id, { search: fileName, limit: 10 });
    const entry = (listed ?? []).find((item) => item.name === fileName);
    if (error || !entry?.metadata) return { error: "Uploaded media file was not found. Upload it again." };
    const metadata = entry.metadata as { mimetype?: string; size?: number };
    const mime = String(metadata.mimetype ?? "");
    const size = Number(metadata.size ?? 0);
    const candidate: SocialAssetInput = {
      storage_path: path,
      public_url: socialMediaPublicUrl(supabaseUrl, path) ?? "",
      media_type: mime.startsWith("video/") ? "video" : mime === "application/pdf" ? "document" : "image",
      mime_type: mime,
      file_name: String(asset.file_name ?? fileName).slice(0, 240),
      size_bytes: size,
    };
    if (!isOwnSocialAsset(candidate, access.merchant.id, supabaseUrl)) {
      return { error: "Uploaded media type or size is not allowed (max 100 MB image/video/PDF)." };
    }
    // Sniff the first bytes of the public file; no redirects followed.
    const head = await fetch(candidate.public_url, {
      headers: { Range: "bytes=0-31" }, redirect: "manual", cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!head || (head.status !== 200 && head.status !== 206)) {
      return { error: "Uploaded media could not be verified. Upload it again." };
    }
    const bytes = new Uint8Array(await head.arrayBuffer());
    if (!mediaMagicMatches(mime, bytes)) {
      return { error: "Media file content does not match its type. Upload a real image, video or PDF." };
    }
    out.push(candidate);
  }
  return { assets: out };
}

export async function POST(request: Request) {
  const access = await getMerchantApiAccess("social");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
  const body = await request.json().catch(() => null) as Body | null;
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400, headers: noStore });
  const connectionIds = [...new Set(body.connectionIds ?? [])].slice(0, 20);
  const hashtags = normalizeHashtags([body.hashtags ?? ""]);
  const scheduledAt = body.scheduledLocal ? dhakaLocalToIso(body.scheduledLocal) : null;
  if (body.status === "scheduled" && (!scheduledAt || new Date(scheduledAt).getTime() <= Date.now())) {
    return NextResponse.json({ error: "Choose a future date and time (Asia/Dhaka)." }, { status: 400, headers: noStore });
  }
  if ((body.status === "scheduled" || body.status === "publish") && connectionIds.length === 0) {
    return NextResponse.json({ error: "Select at least one connected account." }, { status: 400, headers: noStore });
  }
  const secret = process.env.CRON_SECRET?.trim();
  if (body.status === "publish" && (!secret || secret.length < 32)) {
    return NextResponse.json(
      { error: "Publishing scheduler is not configured yet. Save a draft or schedule after setup." },
      { status: 503, headers: noStore }
    );
  }
  const validated = await validateAssets(access, (body.assets ?? []).slice(0, 10));
  if ("error" in validated) return NextResponse.json({ error: validated.error }, { status: 400, headers: noStore });
  const assets = validated.assets;

  const { data: connections, error: connectionsError } = connectionIds.length
    ? await access.supabase.from("social_connections").select("id,platform,status")
        .eq("merchant_id", access.merchant.id).in("id", connectionIds)
    : { data: [], error: null };
  if (connectionsError) return NextResponse.json({ error: connectionsError.message }, { status: 400, headers: noStore });
  if ((connections ?? []).length !== connectionIds.length || (connections ?? []).some((c) => c.status !== "connected")) {
    return NextResponse.json({ error: "A selected account is not connected." }, { status: 400, headers: noStore });
  }
  for (const connection of connections ?? []) {
    const platform = connection.platform as SocialPlatform;
    const errors = validateSocialPost(platform, {
      caption: body.variants?.[platform]?.trim() || body.caption || "",
      linkUrl: body.linkUrl || null, hashtags, assets,
    });
    if (errors.length) return NextResponse.json({ error: errors.join(" ") }, { status: 400, headers: noStore });
  }

  // Atomic save: post + assets + variants + targets in one RPC transaction.
  // Approval is enforced in the DB (non-owner edits are pending only).
  const { data: saved, error: saveError } = await access.supabase.rpc("social_save_post", {
    p_merchant_id: access.merchant.id,
    p_post_id: body.id ?? null,
    p_payload: {
      title: (body.title ?? "").slice(0, 240),
      caption: (body.caption ?? "").slice(0, 10000),
      link_url: body.linkUrl || null,
      hashtags,
      status: body.status === "scheduled" ? "scheduled" : "draft",
      approval_status: body.approval === "pending" ? "pending" : "approved",
      scheduled_at: scheduledAt,
      connection_ids: connectionIds,
      variants: Object.fromEntries(
        (["facebook", "instagram", "linkedin"] as SocialPlatform[])
          .filter((platform) => body.variants?.[platform]?.trim())
          .map((platform) => [platform, body.variants![platform]!.slice(0, 10000)])
      ),
      assets: assets.map((asset, index) => ({ ...asset, sort_order: index })),
    },
  });
  const savedRow = saved as { post_id: string; status: string; approval_status: string } | null;
  if (saveError || !savedRow?.post_id) {
    return NextResponse.json({ error: saveError?.message ?? "Could not save post" }, { status: 400, headers: noStore });
  }
  const postId = savedRow.post_id;

  if (body.status === "publish") {
    if (savedRow.approval_status !== "approved") {
      return NextResponse.json(
        { error: "Post needs owner approval before publishing. It was saved as pending.", postId },
        { status: 409, headers: noStore }
      );
    }
    // Server-side secret claim, one target at a time within a time budget.
    const results = [];
    const startedAt = Date.now();
    for (let i = 0; i < connectionIds.length; i++) {
      if (i > 0 && Date.now() - startedAt > 150_000) break;
      const { data: claimed, error } = await access.supabase.rpc("social_claim_targets", {
        p_secret: secret, p_post_id: postId, p_merchant_id: access.merchant.id, p_limit: 1,
      });
      if (error) return NextResponse.json({ error: error.message, postId, results }, { status: 500, headers: noStore });
      const target = ((claimed ?? []) as ClaimedTarget[])[0];
      if (!target) break;
      results.push(await runClaimedTarget(access.supabase, secret!, target));
    }
    if (results.length === 0) {
      return NextResponse.json(
        { error: "No target could be claimed (channel limit, lease, or account state). Check the post below.", postId, results },
        { status: 409, headers: noStore }
      );
    }
    const completeFailed = results.some((r) => r.completeError);
    return NextResponse.json({ postId, results }, { status: completeFailed ? 500 : 200, headers: noStore });
  }
  return NextResponse.json(
    { postId, status: savedRow.status, approvalStatus: savedRow.approval_status },
    { headers: noStore }
  );
}
