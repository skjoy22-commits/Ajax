// Supabase Edge Function: bkash-create-payment
// Initiates a bKash Tokenized Checkout payment for subscriptions or booking advances.

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { amount, merchantId, invoiceRef, callbackUrl } = await req.json();
    if (!amount || !merchantId || !invoiceRef) {
      return new Response(
        JSON.stringify({ error: "Missing amount, merchantId, or invoiceRef" }),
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
      // Sandbox/dev mock response when bKash credentials are not yet configured
      return new Response(
        JSON.stringify({
          mode: "mock",
          paymentID: `MOCK-BKASH-${Date.now()}`,
          bkashURL: `${callbackUrl || "/merchant/billing"}?paymentID=MOCK&status=success&ref=${encodeURIComponent(invoiceRef)}`,
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    const tokenRes = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        username,
        password,
      },
      body: JSON.stringify({ app_key: appKey, app_secret: appSecret }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.id_token) {
      return new Response(JSON.stringify({ error: "bKash token grant failed" }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }

    const createRes = await fetch(`${baseUrl}/tokenized/checkout/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: tokenData.id_token,
        "X-APP-Key": appKey,
      },
      body: JSON.stringify({
        mode: "0011",
        payerReference: merchantId,
        callbackURL: callbackUrl,
        amount: String(amount),
        currency: "BDT",
        intent: "sale",
        merchantInvoiceNumber: invoiceRef,
      }),
    });

    const createData = await createRes.json();
    return new Response(JSON.stringify(createData), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Payment init failed" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
