import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "crypto";
import { refreshConnectionToken, runClaimedTarget, type ClaimedTarget } from "@/lib/social-server";

export const maxDuration = 300;

function schedulerClient() {
  // Anon key + internal secret checked inside SECURITY DEFINER RPCs.
  // No service-role key is needed in Vercel.
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function authorized(request: Request, secret: string | undefined): boolean {
  if (!secret || secret.length < 32) return false;
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!authorized(request, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = schedulerClient();
  const startedAt = Date.now();

  const { error: cleanupError } = await supabase.rpc("social_cleanup_expired", { p_secret: secret });
  if (cleanupError) return NextResponse.json({ error: cleanupError.message }, { status: 500 });

  // Refresh expiring tokens first (best effort, errors surfaced in count only).
  let refreshed = 0;
  const { data: expiring, error: refreshClaimError } = await supabase.rpc(
    "social_claim_token_refresh", { p_secret: secret, p_limit: 20 }
  );
  if (refreshClaimError) return NextResponse.json({ error: refreshClaimError.message }, { status: 500 });
  for (const row of (expiring ?? []) as Record<string, unknown>[]) {
    if (Date.now() - startedAt > 60_000) break;
    const next = await refreshConnectionToken(row).catch(() => null);
    if (!next) continue;
    const { error } = await supabase.rpc("social_update_connection_token", {
      p_connection_id: row.connection_id,
      p_encrypted_access_token: next.encryptedAccess,
      p_encrypted_refresh_token: next.encryptedRefresh,
      p_token_expires_at: next.tokenExpiresAt,
      p_refresh_expires_at: next.refreshExpiresAt,
      p_secret: secret,
    });
    if (!error) refreshed++;
  }

  // Claim one target at a time (small batch, sequential budget): a slow
  // provider can never strand a large claimed batch behind expiring leases.
  const results = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && Date.now() - startedAt > 90_000) break;
    const { data: claimed, error } = await supabase.rpc("social_claim_targets", {
      p_secret: secret, p_post_id: null, p_merchant_id: null, p_limit: 1,
    });
    if (error) return NextResponse.json({ error: error.message, refreshed, results }, { status: 500 });
    const target = ((claimed ?? []) as ClaimedTarget[])[0];
    if (!target) break;
    results.push(await runClaimedTarget(supabase, secret!, target));
  }
  const completeFailed = results.some((r) => r.completeError);
  return NextResponse.json(
    { refreshed, claimed: results.length, results },
    { status: completeFailed ? 500 : 200 }
  );
}
