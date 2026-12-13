import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function getAuth() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { supabase, merchant: null };
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  return { supabase, merchant };
}

export async function GET() {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data } = await supabase
    .from("google_calendar_connections")
    .select("calendar_id, sync_enabled, updated_at, access_token")
    .eq("merchant_id", merchant.id)
    .maybeSingle();

  return NextResponse.json({
    calendar_id: data?.calendar_id ?? "primary",
    sync_enabled: Boolean(data?.sync_enabled),
    has_token: Boolean(data?.access_token),
    updated_at: data?.updated_at ?? null,
  });
}

export async function POST(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const payload: Record<string, unknown> = {
    merchant_id: merchant.id,
    calendar_id: String(body.calendar_id || "primary").trim() || "primary",
    sync_enabled: Boolean(body.sync_enabled),
    updated_at: new Date().toISOString(),
  };

  if (typeof body.access_token === "string" && body.access_token.trim()) {
    payload.access_token = body.access_token.trim();
  }

  const { error } = await supabase
    .from("google_calendar_connections")
    .upsert(payload, { onConflict: "merchant_id" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
