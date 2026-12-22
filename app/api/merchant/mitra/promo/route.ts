import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString } from "@/lib/api-validation";
import { recordMitraUsage } from "@/lib/mitra/credits";
import { decryptSecret } from "@/lib/secret-crypto";
import { generateAiText, type AiProviderName } from "@/lib/ai/provider";

export async function POST(request: Request) {
  const access = await getMerchantApiAccess("mitra");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant: activeMerchant } = access;

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug, ai_provider, ai_model")
    .eq("id", activeMerchant.id)
    .maybeSingle();
  if (!merchant) return NextResponse.json({ error: "Merchant not found" }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const serviceName = cleanString(body.serviceName, 200) || "Special Service";
  const couponCode = cleanString(body.couponCode, 32).toUpperCase();
  const language = body.language === "en" ? "English" : "Bengali (Bangla + natural Banglish)";
  const provider = (merchant.ai_provider || "auto") as AiProviderName | "auto";
  const requestedModel = merchant.ai_model || undefined;
  const bookingUrl = `/b/${merchant.slug}${couponCode ? `?coupon=${encodeURIComponent(couponCode)}` : ""}`;

  const { data: credentials } = await supabase.rpc("get_merchant_ai_credentials", {
    p_merchant_id: merchant.id,
  });
  const aiCredentials = (credentials ?? {}) as { gemini_api_key?: string | null; openrouter_api_key?: string | null };
  const charge = await recordMitraUsage(supabase, {
    merchantId: merchant.id,
    feature: "promo_writer",
    credits: 1,
    model: "pending",
  });
  if (!charge.ok) {
    return NextResponse.json(
      { error: "Insufficient Mitra credits. Upgrade or top up to continue.", balance: charge.balance },
      { status: 402 }
    );
  }

  const prompt = `Write a short, high-converting Facebook & WhatsApp promo post in ${language} for "${merchant.name}" promoting "${serviceName}". ${couponCode ? `Include promo code "${couponCode}". ` : ""}Include this booking link: ${bookingUrl}. Keep it under 80 words, no fake discounts.`;

  const aiResult = await generateAiText({
    prompt,
    provider,
    model: requestedModel,
    keys: {
      geminiKey: decryptSecret(aiCredentials.gemini_api_key),
      openrouterKey: decryptSecret(aiCredentials.openrouter_api_key),
    },
  });

  const fallbackCopy = `✨ ${merchant.name} — ${serviceName}\n${couponCode ? `🎁 Use code ${couponCode} for your special offer!\n` : ""}📅 Book instantly online: ${bookingUrl}`;
  const copy = aiResult.ok ? aiResult.text : fallbackCopy;
  const modelLabel = aiResult.ok ? `${aiResult.provider}:${aiResult.model}` : "template-fallback";


  return NextResponse.json({
    copy,
    bookingUrl,
    model: modelLabel,
    provider: aiResult.provider,
    aiError: aiResult.ok ? undefined : aiResult.error,
  });
}
