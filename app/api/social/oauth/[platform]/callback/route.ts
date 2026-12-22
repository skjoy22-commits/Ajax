import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { decryptSecret } from "@/lib/secret-crypto";
import { hashOAuthState, type OAuthPlatform } from "@/lib/social";
import { exchangeLinkedInCode, exchangeMetaCode } from "@/lib/social-server";


function back(request: Request, query: string) {
  return NextResponse.redirect(new URL(`/merchant/social?${query}`, request.url));
}

export async function GET(request: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform: raw } = await ctx.params;
  if (raw !== "meta" && raw !== "linkedin") return NextResponse.json({ error: "Unknown platform" }, { status: 404 });
  const platform = raw as OAuthPlatform;
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error") || !code || !state) return back(request, "error=oauth_cancelled");
  const access = await getMerchantApiAccess("social");
  if (!access) return NextResponse.redirect(new URL("/login?next=%2Fmerchant%2Fsocial", request.url));
  const { data, error } = await access.supabase.rpc("social_consume_oauth_state", {
    p_state_hash: hashOAuthState(state),
  });
  const consumed = data as Record<string, unknown> | null;
  if (error || !consumed || consumed.platform !== platform || consumed.merchant_id !== access.merchant.id) {
    return back(request, "error=oauth_state");
  }
  try {
    const accounts = platform === "meta"
      ? await exchangeMetaCode(code)
      : await exchangeLinkedInCode(code, decryptSecret(String(consumed.encrypted_code_verifier ?? "")) ?? "");
    if (!accounts.length) return back(request, platform === "meta" ? "error=no_page" : "error=no_account");
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret || secret.length < 32) return back(request, "error=setup_scheduler");
    const { error: stageError } = await access.supabase.rpc("social_stage_pending_accounts", {
      p_merchant_id: access.merchant.id,
      p_accounts: accounts,
      p_secret: secret,
    });
    if (stageError) return back(request, "error=stage_failed");
    return back(request, "pending=1");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connection failed";
    return back(request, `error=${encodeURIComponent(message.slice(0, 160))}`);
  }
}
