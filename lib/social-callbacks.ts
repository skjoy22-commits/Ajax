import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import { isFreshIssuedAt, verifyMetaSignedRequest } from "@/lib/social";

/** Meta deauthorize + data-deletion callbacks (signed_request verified). */
export async function handleMetaSignedCallback(request: Request) {
  const appSecret = process.env.META_APP_SECRET?.trim();
  const internalSecret = process.env.CRON_SECRET?.trim();
  if (!appSecret || !internalSecret) return Response.json({ error: "Not configured" }, { status: 503 });
  const form = await request.formData().catch(() => null);
  const signed = form?.get("signed_request");
  if (typeof signed !== "string") return Response.json({ error: "Missing signed_request" }, { status: 400 });
  const payload = verifyMetaSignedRequest(signed, appSecret);
  const userId = payload?.user_id;
  if (!payload || typeof userId !== "string") return Response.json({ error: "Invalid signature" }, { status: 401 });
  if (!isFreshIssuedAt(payload.issued_at)) {
    return Response.json({ error: "Stale signed_request" }, { status: 401 });
  }
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  for (const platform of ["facebook", "instagram"]) {
    const { error } = await supabase.rpc("social_delete_provider_user", {
      p_platform: platform, p_provider_user_id: userId, p_secret: internalSecret,
    });
    // Surface failure so Meta retries instead of believing deletion happened.
    if (error) return Response.json({ error: "Deletion failed; retry" }, { status: 500 });
  }
  const confirmationCode = randomUUID();
  const base = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.socialpark.site").replace(/\/+$/, "");
  return Response.json({
    url: `${base}/data-deletion?code=${confirmationCode}`,
    confirmation_code: confirmationCode,
  });
}
