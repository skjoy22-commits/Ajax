// Supabase Edge Function: send-sms
// Cron-secret protected, atomically claims queue rows, and never marks an
// SMS sent when the gateway is unconfigured or returns a logical failure.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function constantTimeEqual(supplied: string, expected: string): boolean {
  let diff = supplied.length ^ expected.length;
  const length = Math.max(supplied.length, expected.length);
  for (let i = 0; i < length; i++) {
    diff |= (supplied.charCodeAt(i) || 0) ^ (expected.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function requireCronSecret(req: Request): Response | null {
  const expected = Deno.env.get("AJAX_CRON_SECRET");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!expected && !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Cron is not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const supplied = req.headers.get("x-cron-secret") || "";
  const authorization = req.headers.get("authorization") || "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7)
    : "";
  const authorized =
    Boolean(expected && constantTimeEqual(supplied, expected)) ||
    Boolean(serviceRoleKey && constantTimeEqual(bearer, serviceRoleKey));
  if (!authorized) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  return null;
}

Deno.serve(async (req) => {
  const cronError = requireCronSecret(req);
  if (cronError) return cronError;
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const smsApiKey = Deno.env.get("SMS_API_KEY");
    const smsSenderId = Deno.env.get("SMS_SENDER_ID");
    const smsEndpoint = Deno.env.get("SMS_ENDPOINT");
    if (!supabaseUrl || !supabaseServiceKey || !smsApiKey || !smsSenderId || !smsEndpoint) {
      return new Response(JSON.stringify({ error: "SMS gateway is not configured" }), {
        status: 503,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: queue, error } = await supabase.rpc("claim_sms_batch", { p_limit: 10 });
    if (error) {
      return new Response(JSON.stringify({ error: "SMS queue unavailable" }), {
        status: 503,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    let sentCount = 0;
    let failedCount = 0;
    for (const item of queue ?? []) {
      let success = false;
      let providerId: string | null = null;
      try {
        const res = await fetch(smsEndpoint, {
          method: "POST",
          signal: AbortSignal.timeout(20_000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            api_key: smsApiKey,
            sender_id: smsSenderId,
            number: item.to_phone,
            message: item.body,
          }),
        });
        const data = await res.json().catch(() => ({}));
        const logicalSuccess =
          data?.success === true ||
          data?.status === "success" ||
          data?.status === "sent" ||
          Boolean(data?.id || data?.message_id);
        success = res.ok && logicalSuccess;
        providerId = data?.id || data?.message_id ? String(data.id || data.message_id) : null;
      } catch {
        success = false;
      }
      await supabase.rpc("complete_sms_delivery", {
        p_id: item.id,
        p_success: success,
        p_provider_msg_id: providerId,
        p_error: success ? null : "provider_failed",
      });
      if (success) sentCount++;
      else failedCount++;
    }
    return new Response(
      JSON.stringify({ processed: (queue ?? []).length, sent: sentCount, failed: failedCount }),
      { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
    );
  } catch {
    return new Response(JSON.stringify({ error: "SMS job failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
});
