import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseWhatsAppWebhook, verifyWhatsAppSignature } from "@/lib/whatsapp";

/**
 * Meta WhatsApp Cloud API verification challenge.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || "ajax-whatsapp-verify";
  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

/**
 * Receives incoming WhatsApp messages with HMAC signature check and explicit merchant slug.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (appSecret) {
    const sig = request.headers.get("x-hub-signature-256");
    if (!verifyWhatsAppSignature(rawBody, sig, appSecret)) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const incoming = parseWhatsAppWebhook(payload);
  if (incoming.length === 0) {
    return NextResponse.json({ received: 0 });
  }

  const url = new URL(request.url);
  const merchantSlug = url.searchParams.get("slug")?.trim();
  if (!merchantSlug) {
    return NextResponse.json({ error: "Missing merchant slug query parameter" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name")
    .eq("slug", merchantSlug)
    .maybeSingle();

  if (!merchant) {
    return NextResponse.json({ error: "Merchant not resolved" }, { status: 404 });
  }

  let stored = 0;
  for (const msg of incoming) {
    const { data: existingCustomer } = await supabase
      .from("customers")
      .select("id")
      .eq("merchant_id", merchant.id)
      .eq("phone", msg.from)
      .maybeSingle();

    let customerId = existingCustomer?.id;
    if (!customerId) {
      const { data: created } = await supabase
        .from("customers")
        .insert({ merchant_id: merchant.id, name: msg.name, phone: msg.from })
        .select("id")
        .single();
      customerId = created?.id;
    }

    if (!customerId) continue;

    const { data: existingConv } = await supabase
      .from("conversations")
      .select("id")
      .eq("merchant_id", merchant.id)
      .eq("customer_id", customerId)
      .eq("channel", "whatsapp")
      .maybeSingle();

    let convId = existingConv?.id;
    if (!convId) {
      const { data: newConv } = await supabase
        .from("conversations")
        .insert({ merchant_id: merchant.id, customer_id: customerId, channel: "whatsapp" })
        .select("id")
        .single();
      convId = newConv?.id;
    }

    if (!convId) continue;

    const { error: msgErr } = await supabase.from("messages").insert({
      conversation_id: convId,
      merchant_id: merchant.id,
      sender: "customer",
      body: msg.text,
    });

    if (!msgErr) stored++;
  }

  return NextResponse.json({ received: incoming.length, stored });
}
