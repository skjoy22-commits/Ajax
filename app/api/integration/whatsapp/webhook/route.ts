import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { parseWhatsAppWebhook, verifyWhatsAppSignature } from "@/lib/whatsapp";
import { timingSafeEqual } from "crypto";

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: Request) {
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expectedToken) {
    return NextResponse.json({ error: "WhatsApp webhook is not configured" }, { status: 503 });
  }
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && challenge && safeEqual(token, expectedToken)) {
    return new Response(challenge, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!appSecret || !supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "WhatsApp webhook is not configured" }, { status: 503 });
  }
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }
  if (!verifyWhatsAppSignature(rawBody, request.headers.get("x-hub-signature-256"), appSecret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const incoming = parseWhatsAppWebhook(payload).slice(0, 20);
  if (incoming.length === 0) return NextResponse.json({ received: 0, stored: 0 });

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let stored = 0;
  for (const msg of incoming) {
    const phoneNumberId = msg.phoneNumberId?.trim();
    const from = msg.from.replace(/[^\d+]/g, "").slice(0, 32);
    const text = msg.text.trim().slice(0, 4000);
    if (!phoneNumberId || !from || !text) continue;
    const { data: connection } = await supabase
      .from("merchant_whatsapp_connections")
      .select("merchant_id")
      .eq("phone_number_id", phoneNumberId)
      .eq("active", true)
      .maybeSingle();
    if (!connection?.merchant_id) continue;

    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .upsert(
        { merchant_id: connection.merchant_id, name: msg.name.slice(0, 160) || from, phone: from },
        { onConflict: "merchant_id,phone" }
      )
      .select("id")
      .single();
    if (customerError || !customer) continue;

    let { data: conversation } = await supabase
      .from("conversations")
      .select("id")
      .eq("merchant_id", connection.merchant_id)
      .eq("customer_id", customer.id)
      .eq("channel", "whatsapp")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!conversation) {
      const created = await supabase
        .from("conversations")
        .insert({ merchant_id: connection.merchant_id, customer_id: customer.id, channel: "whatsapp" })
        .select("id")
        .single();
      conversation = created.data;
    }
    if (!conversation) continue;
    const { error: messageError } = await supabase.from("messages").insert({
      conversation_id: conversation.id,
      merchant_id: connection.merchant_id,
      sender: "customer",
      body: text,
      external_message_id: msg.messageId ? msg.messageId.slice(0, 200) : null,
    });
    if (!messageError) stored++;
    else if (messageError.code !== "23505") continue;
  }
  return NextResponse.json({ received: incoming.length, stored });
}
