import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { encryptSecret } from "@/lib/secret-crypto";
import { createOAuthState, oauthRedirectUri, pkcePair, socialSetup, type OAuthPlatform } from "@/lib/social";
import { linkedinAuthorizeUrl, metaAuthorizeUrl } from "@/lib/social-server";


export async function GET(_request: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform: raw } = await ctx.params;
  if (raw !== "meta" && raw !== "linkedin") return NextResponse.json({ error: "Unknown platform" }, { status: 404 });
  const platform = raw as OAuthPlatform;
  const access = await getMerchantApiAccess("social");
  if (!access) return NextResponse.redirect(new URL("/login?next=%2Fmerchant%2Fsocial", _request.url));
  const setup = socialSetup();
  if (!setup.encryption || !setup.scheduler || (platform === "meta" ? !setup.meta : !setup.linkedin)) {
    return NextResponse.redirect(new URL(`/merchant/social?setup=${platform}`, _request.url));
  }
  const { state, stateHash } = createOAuthState();
  const pkce = platform === "linkedin" ? pkcePair() : null;
  const encryptedVerifier = pkce ? encryptSecret(pkce.verifier) : null;
  if (pkce && !encryptedVerifier) return NextResponse.redirect(new URL("/merchant/social?error=encryption", _request.url));
  const { error } = await access.supabase.rpc("social_create_oauth_state", {
    p_merchant_id: access.merchant.id,
    p_platform: platform,
    p_state_hash: stateHash,
    p_encrypted_code_verifier: encryptedVerifier,
    p_redirect_uri: oauthRedirectUri(platform),
  });
  if (error) return NextResponse.redirect(new URL("/merchant/social?error=oauth_state", _request.url));
  return NextResponse.redirect(platform === "meta" ? metaAuthorizeUrl(state) : linkedinAuthorizeUrl(state, pkce!.challenge));
}
