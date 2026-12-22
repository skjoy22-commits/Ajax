// Supabase Edge Function: bkash-create-payment
// Authenticated owner only. Amount/merchant/plan/invoice/callback are
// server-derived; client-supplied amount or callback URL is never trusted.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function bkashToken(baseUrl: string, appKey: string, appSecret: string, username: string, password: string) {
  const res = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/json", username, password },
    body: JSON.stringify({ app_key: appKey, app_secret: appSecret }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id_token) throw new Error("provider_token_failed");
  return String(data.id_token);
}

Deno.serve(async (req) => {
  if (Deno.env.get("AJAX_PAYMENTS_ENABLED")?.trim().toLowerCase() !== "true") {
    return json({ error: "Payments are currently unavailable" }, 503);
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const appKey = Deno.env.get("BKASH_APP_KEY");
  const appSecret = Deno.env.get("BKASH_APP_SECRET");
  const username = Deno.env.get("BKASH_USERNAME");
  const password = Deno.env.get("BKASH_PASSWORD");
  const callbackUrl = Deno.env.get("BKASH_CALLBACK_URL");
  const baseUrl = Deno.env.get("BKASH_BASE_URL");
  if (!supabaseUrl || !anonKey || !serviceKey || !appKey || !appSecret || !username || !password || !callbackUrl || !baseUrl) {
    return json({ error: "bKash checkout is not configured" }, 503);
  }
  let callback: URL;
  try {
    callback = new URL(callbackUrl);
    if (callback.protocol !== "https:") throw new Error("https required");
  } catch {
    return json({ error: "bKash checkout is not configured" }, 503);
  }

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const email = userData?.user?.email?.toLowerCase();
  if (userError || !email) return json({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const planId = String(body.plan_id || "");
  const merchantId = body.merchant_id ? String(body.merchant_id) : null;
  if (!["growth", "business"].includes(planId)) return json({ error: "Invalid plan" }, 400);
  if (merchantId && !/^[0-9a-f-]{36}$/i.test(merchantId)) return json({ error: "Invalid merchant" }, 400);

  const service = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: intent, error: intentError } = await service.rpc("create_bkash_payment_intent", {
    p_owner_email: email,
    p_merchant_id: merchantId,
    p_plan_id: planId,
  });
  if (intentError || !intent) return json({ error: "Could not create payment intent" }, 409);

  try {
    const token = await bkashToken(baseUrl, appKey, appSecret, username, password);
    const createRes = await fetch(`${baseUrl}/tokenized/checkout/create`, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: token,
        "X-APP-Key": appKey,
      },
      body: JSON.stringify({
        mode: "0011",
        payerReference: intent.merchant_id,
        callbackURL: callback.toString(),
        amount: String(intent.amount_bdt),
        currency: "BDT",
        intent: "sale",
        merchantInvoiceNumber: intent.merchant_invoice_number,
      }),
    });
    const createData = await createRes.json().catch(() => ({}));
    const paymentID = String(createData.paymentID || "");
    const bkashURL = String(createData.bkashURL || "");
    if (!createRes.ok || !paymentID || !bkashURL) {
      return json({ error: "Payment provider could not create checkout" }, 502);
    }
    const { error: attachError } = await service.rpc("attach_bkash_provider_payment", {
      p_intent_id: intent.intent_id,
      p_provider_payment_id: paymentID,
    });
    if (attachError) return json({ error: "Could not bind payment intent" }, 502);
    return json({
      paymentID,
      bkashURL,
      intent_id: intent.intent_id,
      subscription_id: intent.subscription_id,
      amount_bdt: intent.amount_bdt,
      currency: "BDT",
      plan_id: intent.plan_id,
    });
  } catch {
    return json({ error: "Payment provider unavailable" }, 502);
  }
});
