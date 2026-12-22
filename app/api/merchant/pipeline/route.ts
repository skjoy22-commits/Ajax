import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString, finiteAmount, isUuid, oneOf } from "@/lib/api-validation";

async function getAuth() {
  const access = await getMerchantApiAccess("pipeline");
  return access;
}

export async function GET() {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const { data, error } = await supabase
    .from("pipeline_deals")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ deals: data ?? [] });
}

export async function POST(request: Request) {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));
  if (!body.customer_name || !body.service_name) {
    return NextResponse.json({ error: "Missing customer_name or service_name" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("pipeline_deals")
    .insert({
      merchant_id: merchant.id,
      customer_name: cleanString(body.customer_name, 160),
      customer_phone: cleanString(body.customer_phone, 32),
      service_name: cleanString(body.service_name, 200),
      value_bdt: finiteAmount(body.value_bdt ?? 0) ?? 0,
      stage: oneOf(body.stage, ["stage-lead", "stage-contacted", "stage-booked", "stage-won"] as const) ?? "stage-lead",
      source_tag: cleanString(body.source_tag, 80) || "Direct",
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ deal: data });
}

export async function PATCH(request: Request) {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));
  const stage = oneOf(body.stage, ["stage-lead", "stage-contacted", "stage-booked", "stage-won"] as const);
  if (!isUuid(body.id) || !stage) {
    return NextResponse.json({ error: "Missing id or stage" }, { status: 400 });
  }

  const { error } = await supabase
    .from("pipeline_deals")
    .update({ stage })
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
