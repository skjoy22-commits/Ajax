import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString, finiteAmount, isUuid, oneOf } from "@/lib/api-validation";

export async function GET() {
  const access = await getMerchantApiAccess("campaigns");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;
  const { data, error } = await supabase
    .from("marketing_campaigns")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Campaign storage is not ready. Apply migration 0021 first." },
      { status: 503 }
    );
  }
  return NextResponse.json({ campaigns: data ?? [] });
}

export async function POST(request: Request) {
  const access = await getMerchantApiAccess("campaigns");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;
  const body = await request.json().catch(() => ({}));
  const name = cleanString(body.name, 160);
  const channel = cleanString(body.channel, 80) || "Meta Ads (Instagram + FB)";
  const budget = finiteAmount(body.budget_bdt ?? 0);

  if (!name || budget === null) {
    return NextResponse.json({ error: "Invalid campaign name or budget" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("marketing_campaigns")
    .insert({
      merchant_id: merchant.id,
      name,
      channel: channel || "Meta Ads (Instagram + FB)",
      budget_bdt: budget,
      status: "scheduled",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Campaign storage is not ready. Apply migration 0021 first." },
      { status: 503 }
    );
  }
  return NextResponse.json({ campaign: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const access = await getMerchantApiAccess("campaigns");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;
  const body = await request.json().catch(() => ({}));
  const status = oneOf(body.status, ["scheduled", "active", "completed"] as const);
  if (!isUuid(body.id) || !status) {
    return NextResponse.json({ error: "Missing id or valid status" }, { status: 400 });
  }

  const { error } = await supabase
    .from("marketing_campaigns")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  if (error) {
    return NextResponse.json(
      { error: "Campaign storage is not ready. Apply migration 0021 first." },
      { status: 503 }
    );
  }
  return NextResponse.json({ ok: true });
}
