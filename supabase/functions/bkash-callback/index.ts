// Supabase Edge Function: bkash-callback
// Verifies bKash payment via Execute Payment API before activating any subscription.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const paymentID = url.searchParams.get("paymentID");
  const status = url.searchParams.get("status");
  const ref = url.searchParams.get("ref");

  if (!paymentID || status !== "success" || !ref) {
    return new Response(
      JSON.stringify({ ok: false, status: status || "cancelled", paymentID }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const appKey = Deno.env.get("BKASH_APP_KEY");
  const appSecret = Deno.env.get("BKASH_APP_SECRET");
  const username = Deno.env.get("BKASH_USERNAME");
  const password = Deno.env.get("BKASH_PASSWORD");
  const baseUrl =
    Deno.env.get("BKASH_BASE_URL") || "https://tokenized.sandbox.bka.sh/v1.2.0-beta";

  if (!appKey || !appSecret || !username || !password) {
    return new Response(
      JSON.stringify({ ok: false, error: "bKash credentials not configured; cannot verify payment" }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  // Verify payment with bKash Execute API (never trust raw callback query params)
  const tokenRes = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
    method: "POST",
    headers: { "Content-Type": "application/json", username, password },
    body: JSON.stringify({ app_key: appKey, app_secret: appSecret }),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenData.id_token) {
    return new Response(JSON.stringify({ ok: false, error: "bKash token grant failed" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  const execRes = await fetch(`${baseUrl}/tokenized/checkout/execute`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: tokenData.id_token,
      "X-APP-Key": appKey,
    },
    body: JSON.stringify({ paymentID }),
  });
  const execData = await execRes.json().catch(() => ({}));

  if (execData.transactionStatus !== "Completed") {
    return new Response(
      JSON.stringify({ ok: false, error: "Payment not completed", detail: execData.statusMessage }),
      { status: 402, headers: { "Content-Type": "application/json" } }
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (supabaseUrl && serviceKey) {
    const supabase = createClient(supabaseUrl, serviceKey);
    await supabase
      .from("subscriptions")
      .update({
        status: "active",
        verified: true,
        trx_id: execData.trxID || paymentID,
      })
      .eq("id", ref);
  }

  return new Response(
    JSON.stringify({ ok: true, paymentID, trxID: execData.trxID, ref, status: "verified" }),
    { headers: { "Content-Type": "application/json" } }
  );
});
