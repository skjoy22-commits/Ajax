import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { isUuid } from "@/lib/api-validation";

async function getAuth() {
  const access = await getMerchantApiAccess("campaigns");
  return access;
}

export async function GET() {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const { data, error } = await supabase
    .from("coupons")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ coupons: data ?? [], slug: merchant.slug });
}

export async function POST(request: Request) {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));
  const code = String(body.code ?? "").trim().toUpperCase();
  const discount = Number(body.discount_percent ?? 0);

  if (!/^[A-Z0-9_-]{3,32}$/.test(code) || !Number.isInteger(discount) || discount <= 0 || discount > 100) {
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

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ coupon: data });
}

export async function PATCH(request: Request) {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));
  if (!isUuid(body.id) || typeof body.active !== "boolean") {
    return NextResponse.json({ error: "Missing id or active boolean" }, { status: 400 });
  }

  const { error } = await supabase
    .from("coupons")
    .update({ active: body.active })
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
