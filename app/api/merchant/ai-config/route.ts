import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function maskKey(k?: string | null): string | null {
  if (!k || k.length < 8) return k ? "••••" : null;
  return `${k.slice(0, 4)}••••${k.slice(-4)}`;
}

async function getAuth() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { supabase, merchant: null };
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, ai_provider, ai_model, gemini_api_key, openrouter_api_key")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  return { supabase, merchant };
}

export async function GET() {
  const { merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({
    ai_provider: merchant.ai_provider || "auto",
    ai_model: merchant.ai_model || "",
    has_gemini_key: Boolean(merchant.gemini_api_key || process.env.GEMINI_API_KEY),
    has_openrouter_key: Boolean(merchant.openrouter_api_key || process.env.OPENROUTER_API_KEY),
    gemini_preview: maskKey(merchant.gemini_api_key),
    openrouter_preview: maskKey(merchant.openrouter_api_key),
  });
}

export async function POST(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const updates: Record<string, unknown> = {};

  if (body.ai_provider && ["auto", "gemini", "openrouter"].includes(body.ai_provider)) {
    updates.ai_provider = body.ai_provider;
  }
  if (typeof body.ai_model === "string") {
    updates.ai_model = body.ai_model.trim() || null;
  }
  if (typeof body.gemini_api_key === "string" && body.gemini_api_key.trim()) {
    updates.gemini_api_key = body.gemini_api_key.trim();
  } else if (body.clear_gemini) {
    updates.gemini_api_key = null;
  }
  if (typeof body.openrouter_api_key === "string" && body.openrouter_api_key.trim()) {
    updates.openrouter_api_key = body.openrouter_api_key.trim();
  } else if (body.clear_openrouter) {
    updates.openrouter_api_key = null;
  }

  const { error } = await supabase
    .from("merchants")
    .update(updates)
    .eq("id", merchant.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
