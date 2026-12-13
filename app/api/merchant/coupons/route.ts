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
    .select("id, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  return { supabase, merchant };
}

export async function GET() {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("coupons")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ coupons: data ?? [], slug: merchant.slug });
}

export async function POST(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const code = String(body.code ?? "").trim().toUpperCase();
  const discount = Number(body.discount_percent ?? 0);

  if (!code || discount <= 0 || discount > 100) {
    return NextResponse.json({ error: "Invalid coupon code or discount" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("coupons")
    .insert({
      merchant_id: merchant.id,
      code,
      discount_percent: discount,
      active: true,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ coupon: data });
}

export async function PATCH(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (!body.id || typeof body.active !== "boolean") {
    return NextResponse.json({ error: "Missing id or active boolean" }, { status: 400 });
  }

  const { error } = await supabase
    .from("coupons")
    .update({ active: body.active })
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
