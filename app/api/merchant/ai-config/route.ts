import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString, oneOf } from "@/lib/api-validation";
import { encryptSecret } from "@/lib/secret-crypto";

async function getOwnerAccess() {
  const access = await getMerchantApiAccess("settings");
  return access?.role === "owner" ? access : null;
}

export async function GET() {
  const access = await getOwnerAccess();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const [{ data: config }, { data: secretStatus, error }] = await Promise.all([
    supabase
      .from("merchants")
      .select("ai_provider, ai_model")
      .eq("id", merchant.id)
      .maybeSingle(),
    supabase.rpc("get_merchant_secret_status", { p_merchant_id: merchant.id }),
  ]);
  if (error) {
    return NextResponse.json(
      { error: "Secure secret storage is not configured yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const status = (secretStatus ?? {}) as Record<string, unknown>;
  return NextResponse.json(
    {
      ai_provider: config?.ai_provider || "auto",
      ai_model: config?.ai_model || "",
      has_gemini_key: Boolean(status.has_gemini_key || process.env.GEMINI_API_KEY),
      has_openrouter_key: Boolean(
        status.has_openrouter_key || process.env.OPENROUTER_API_KEY
      ),
      gemini_preview: status.gemini_preview ?? null,
      openrouter_preview: status.openrouter_preview ?? null,
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}

export async function POST(request: Request) {
  const access = await getOwnerAccess();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  const provider = oneOf(body.ai_provider, ["auto", "gemini", "openrouter"] as const);
  const model = cleanString(body.ai_model, 160);
  const { error: configError } = await supabase
    .from("merchants")
    .update({
      ...(provider ? { ai_provider: provider } : {}),
      ...(typeof body.ai_model === "string" ? { ai_model: model || null } : {}),
    })
    .eq("id", merchant.id);
  if (configError) {
    return NextResponse.json({ error: "Could not save AI settings." }, { status: 500 });
  }

  const geminiKey = cleanString(body.gemini_api_key, 512);
  const openrouterKey = cleanString(body.openrouter_api_key, 512);
  if (geminiKey || openrouterKey || body.clear_gemini || body.clear_openrouter) {
    const encryptedGemini = geminiKey ? encryptSecret(geminiKey) : null;
    const encryptedOpenrouter = openrouterKey ? encryptSecret(openrouterKey) : null;
    if ((geminiKey && !encryptedGemini) || (openrouterKey && !encryptedOpenrouter)) {
      return NextResponse.json(
        { error: "Secret encryption is not configured yet." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    const { error } = await supabase.rpc("set_merchant_ai_secrets", {
      p_merchant_id: merchant.id,
      p_gemini_api_key: encryptedGemini,
      p_openrouter_api_key: encryptedOpenrouter,
      p_clear_gemini: Boolean(body.clear_gemini),
      p_clear_openrouter: Boolean(body.clear_openrouter),
    });
    if (error) {
      return NextResponse.json(
        { error: "Secure secret storage is not configured yet." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
