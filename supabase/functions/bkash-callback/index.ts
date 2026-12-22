// Supabase Edge Function: bkash-callback
// Executes with bKash, then activates only through the bound payment intent.
// Amount/currency/invoice/trx replay checks happen in Postgres.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req) => {
  if (Deno.env.get("AJAX_PAYMENTS_ENABLED")?.trim().toLowerCase() !== "true") {
    return json({ ok: false, error: "Payments are currently unavailable" }, 503);
  }
  const url = new URL(req.url);
  const paymentID = url.searchParams.get("paymentID") || "";
  const status = url.searchParams.get("status") || "";
  if (!paymentID || status !== "success") {
    return json({ ok: false, error: "Payment was not completed" }, 400);
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const appKey = Deno.env.get("BKASH_APP_KEY");
  const appSecret = Deno.env.get("BKASH_APP_SECRET");
  const username = Deno.env.get("BKASH_USERNAME");
  const password = Deno.env.get("BKASH_PASSWORD");
  const baseUrl = Deno.env.get("BKASH_BASE_URL");
  if (!supabaseUrl || !serviceKey || !appKey || !appSecret || !username || !password || !baseUrl) {
    return json({ ok: false, error: "bKash checkout is not configured" }, 503);
  }

  try {
    const tokenRes = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: { "Content-Type": "application/json", username, password },
      body: JSON.stringify({ app_key: appKey, app_secret: appSecret }),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.id_token) {
      return json({ ok: false, error: "Payment verification unavailable" }, 502);
    }
    const execRes = await fetch(`${baseUrl}/tokenized/checkout/execute`, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: String(tokenData.id_token),
        "X-APP-Key": appKey,
      },
      body: JSON.stringify({ paymentID }),
    });
    const execData = await execRes.json().catch(() => ({}));
    if (!execRes.ok || execData.transactionStatus !== "Completed") {
      return json({ ok: false, error: "Payment not completed" }, 402);
    }
    const amount = Number(execData.amount);
    const currency = String(execData.currency || "");
    const invoice = String(execData.merchantInvoiceNumber || "");
    const trxID = String(execData.trxID || "");
    if (!Number.isFinite(amount) || amount <= 0 || currency !== "BDT" || !invoice || !trxID) {
      return json({ ok: false, error: "Payment verification failed" }, 402);
    }
    const service = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await service.rpc("complete_bkash_payment", {
      p_provider_payment_id: paymentID,
      p_provider_trx_id: trxID,
      p_amount: amount,
      p_currency: currency,
      p_merchant_invoice_number: invoice,
      p_payer_reference: execData.payerReference ? String(execData.payerReference) : null,
    });
    if (error || !data?.ok) {
      return json({ ok: false, error: "Payment could not be activated" }, 409);
    }
    return json({
      ok: true,
      status: "verified",
      subscription_id: data.subscription_id,
      already_completed: Boolean(data.already_completed),
    });
  } catch {
    return json({ ok: false, error: "Payment verification unavailable" }, 502);
  }
});
