import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString } from "@/lib/api-validation";
import { recordMitraUsage } from "@/lib/mitra/credits";
import { decryptSecret } from "@/lib/secret-crypto";
import { generateAiText, type AiProviderName } from "@/lib/ai/provider";
import { getVerticalLabels } from "@/lib/vertical";

export async function POST(request: Request) {
  const access = await getMerchantApiAccess("mitra");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant: activeMerchant } = access;

  let body: { message?: string; provider?: AiProviderName | "auto"; model?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const prompt = cleanString(body.message, 4000);
  if (!prompt) {
    return NextResponse.json({ error: "Empty message" }, { status: 400 });
  }

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug, locale, business_type, advance_percent, credit_balance, ai_provider, ai_model")
    .eq("id", activeMerchant.id)
    .maybeSingle();

  if (!merchant) {
    return NextResponse.json({ error: "Merchant not found" }, { status: 404 });
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const [{ data: todayBookings }, { data: services }, { count: pendingDecisions }] =
    await Promise.all([
      supabase
        .from("bookings")
        .select("id, start_at, status, advance_due, customers(name), services(name)")
        .eq("merchant_id", merchant.id)
        .gte("start_at", todayStart.toISOString())
        .lte("start_at", todayEnd.toISOString()),
      supabase
        .from("services")
        .select("name, price_mode, price_min, duration_min")
        .eq("merchant_id", merchant.id)
        .eq("active", true)
        .limit(15),
      supabase
        .from("ai_decisions")
        .select("id", { count: "exact", head: true })
        .eq("merchant_id", merchant.id)
        .eq("status", "waiting"),
    ]);

  const bookingsList = todayBookings ?? [];
  const servicesList = services ?? [];
  const vl = getVerticalLabels(
    merchant.business_type,
    merchant.locale === "bn" ? "bn" : "en"
  );
  const contextSummary = {
    merchantName: merchant.name,
    industry: vl.name,
    todayBookingsCount: bookingsList.length,
    pendingDecisions: pendingDecisions ?? 0,
    activeServicesCount: servicesList.length,
    creditBalance: merchant.credit_balance ?? 0,
    bookingLink: `/b/${merchant.slug}`,
  };

  const { data: credentials } = await supabase.rpc("get_merchant_ai_credentials", {
    p_merchant_id: merchant.id,
  });
  const aiCredentials = (credentials ?? {}) as { gemini_api_key?: string | null; openrouter_api_key?: string | null };
  const charge = await recordMitraUsage(supabase, {
    merchantId: merchant.id,
    feature: "mitra_chat",
    credits: 1,
    model: "pending",
  });
  if (!charge.ok) {
    return NextResponse.json(
      { error: "Insufficient Mitra credits. Upgrade or top up to continue.", balance: charge.balance },
      { status: 402 }
    );
  }

  contextSummary.creditBalance = charge.balance;
  let reply = "";
  let actionLink: { href: string; label: string } | undefined;
  let usedModel = "db-grounded-assistant";

  const aiResult = await generateAiText({
    provider: (merchant.ai_provider || "auto") as AiProviderName | "auto",
    model: merchant.ai_model || undefined,
    keys: {
      geminiKey: decryptSecret(aiCredentials.gemini_api_key),
      openrouterKey: decryptSecret(aiCredentials.openrouter_api_key),
    },
    prompt: `You are Mitra, the AI ${vl.booking.toLowerCase()}-desk assistant for "${merchant.name}" — a ${vl.name} business. ${vl.mitraPersona}\nSpeak this business's language: call a booked slot a "${vl.booking}", a client a "${vl.customer}", and offerings "${vl.servicePlural}". Answer concisely in the user's language (English or Bengali). Never invent prices or ${vl.bookingPlural.toLowerCase()}. Grounded store state: ${JSON.stringify(contextSummary)}. Active ${vl.servicePlural.toLowerCase()}: ${JSON.stringify(servicesList)}.\n\nMerchant asks: ${prompt}`,
  });
  if (aiResult.ok) {
    reply = aiResult.text;
    usedModel = `${aiResult.provider}:${aiResult.model}`;
  }

  const lower = prompt.toLowerCase();
  if (!reply) {
    if (lower.includes("schedule") || lower.includes("booking") || lower.includes("today")) {
      reply =
        bookingsList.length > 0
          ? `${merchant.name} has ${bookingsList.length} ${vl.booking.toLowerCase()}(s) scheduled today. Pending decisions: ${contextSummary.pendingDecisions}.`
          : `No ${vl.bookingPlural.toLowerCase()} scheduled for today at ${merchant.name} yet. Share your ${vl.booking.toLowerCase()} link (${contextSummary.bookingLink}) to start receiving ${vl.bookingPlural.toLowerCase()}.`;
      actionLink = { href: "/merchant/bookings", label: `Open ${vl.bookingPlural} Desk →` };
    } else if (lower.includes("decision") || lower.includes("pending") || lower.includes("nudge")) {
      reply = `You have ${contextSummary.pendingDecisions} pending AI decision(s) waiting for your review.`;
      actionLink = { href: "/merchant/decisions", label: "Review Decisions →" };
    } else if (lower.includes("credit") || lower.includes("usage") || lower.includes("billing")) {
      reply = `Current Mitra credit balance: ${contextSummary.creditBalance} credits. You have ${contextSummary.activeServicesCount} active ${vl.servicePlural.toLowerCase()}.`;
      actionLink = { href: "/merchant/billing", label: "View Credits & Billing →" };
    } else if (lower.includes("promo") || lower.includes("offer") || lower.includes("campaign")) {
      reply = `You have ${contextSummary.activeServicesCount} active ${vl.servicePlural.toLowerCase()}. Create a targeted offer or share your ${vl.booking.toLowerCase()} link (${contextSummary.bookingLink}) with past ${vl.customerPlural.toLowerCase()}.`;
      actionLink = { href: "/merchant/campaigns", label: "Open Campaigns →" };
    } else {
      reply = `${merchant.name} status: ${bookingsList.length} ${vl.booking.toLowerCase()}(s) today, ${contextSummary.activeServicesCount} active ${vl.servicePlural.toLowerCase()}, ${contextSummary.pendingDecisions} pending decision(s), and ${contextSummary.creditBalance} Mitra credits remaining.`;
      actionLink = { href: "/merchant/bookings", label: `Open ${vl.bookingPlural} →` };
    }
  }

  return NextResponse.json({
    reply,
    actionLink,
    model: usedModel,
    context: contextSummary,
  });
}
