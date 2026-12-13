import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordMitraUsage } from "@/lib/mitra/credits";
import { generateAiText, type AiProviderName } from "@/lib/ai/provider";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug, ai_provider, ai_model, gemini_api_key, openrouter_api_key")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) return NextResponse.json({ error: "Merchant not found" }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const serviceName = String(body.serviceName ?? "Special Service").trim();
  const couponCode = String(body.couponCode ?? "").trim().toUpperCase();
  const language = body.language === "en" ? "English" : "Bengali (Bangla + natural Banglish)";
  const provider =
    (body.provider && body.provider !== "auto" ? body.provider : merchant.ai_provider || "auto") as
      | AiProviderName
      | "auto";
  const requestedModel =
    typeof body.model === "string" && body.model.trim()
      ? body.model.trim()
      : merchant.ai_model || undefined;
  const bookingUrl = `/b/${merchant.slug}${couponCode ? `?coupon=${encodeURIComponent(couponCode)}` : ""}`;

  const prompt = `Write a short, high-converting Facebook & WhatsApp promo post in ${language} for "${merchant.name}" promoting "${serviceName}". ${couponCode ? `Include promo code "${couponCode}". ` : ""}Include this booking link: ${bookingUrl}. Keep it under 80 words, no fake discounts.`;

  const aiResult = await generateAiText({
    prompt,
    provider,
    model: requestedModel,
    keys: {
      geminiKey: merchant.gemini_api_key,
      openrouterKey: merchant.openrouter_api_key,
    },
  });

  const fallbackCopy = `✨ ${merchant.name} — ${serviceName}\n${couponCode ? `🎁 Use code ${couponCode} for your special offer!\n` : ""}📅 Book instantly online: ${bookingUrl}`;
  const copy = aiResult.ok ? aiResult.text : fallbackCopy;
  const modelLabel = aiResult.ok ? `${aiResult.provider}:${aiResult.model}` : "template-fallback";

  try {
    await recordMitraUsage(supabase, {
      merchantId: merchant.id,
      feature: "promo_writer",
      credits: 1,
      model: modelLabel,
    });
  } catch {
    // non-blocking
  }

  return NextResponse.json({
    copy,
    bookingUrl,
    model: modelLabel,
    provider: aiResult.provider,
    aiError: aiResult.ok ? undefined : aiResult.error,
  });
}
