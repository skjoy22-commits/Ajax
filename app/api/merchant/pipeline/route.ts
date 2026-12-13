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

  const { data, error } = await supabase
    .from("pipeline_deals")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deals: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (!body.customer_name || !body.service_name) {
    return NextResponse.json({ error: "Missing customer_name or service_name" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("pipeline_deals")
    .insert({
      merchant_id: merchant.id,
      customer_name: String(body.customer_name).trim(),
      customer_phone: String(body.customer_phone ?? "").trim(),
      service_name: String(body.service_name).trim(),
      value_bdt: Number(body.value_bdt ?? 0),
      stage: body.stage || "stage-lead",
      source_tag: String(body.source_tag || "Direct"),
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deal: data });
}

export async function PATCH(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (!body.id || !body.stage) {
    return NextResponse.json({ error: "Missing id or stage" }, { status: 400 });
  }

  const { error } = await supabase
    .from("pipeline_deals")
    .update({ stage: body.stage })
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
