import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString, finiteAmount, isUuid, oneOf } from "@/lib/api-validation";

async function getAuth() {
  const access = await getMerchantApiAccess("invoices");
  return access;
}

export async function GET() {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const { data, error } = await supabase
    .from("invoices")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ invoices: data ?? [] });
}

export async function POST(request: Request) {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));
  if (!body.customer_name || !body.service_name) {
    return NextResponse.json({ error: "Missing customer_name or service_name" }, { status: 400 });
  }

  const status = body.status === "quote" ? "quote" : "unpaid";
  const prefix = status === "quote" ? "QT" : "INV";
  const invoiceNumber = `${prefix}-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

  const { data, error } = await supabase
    .from("invoices")
    .insert({
      merchant_id: merchant.id,
      invoice_number: invoiceNumber,
      customer_name: cleanString(body.customer_name, 160),
      customer_phone: cleanString(body.customer_phone, 32),
      service_name: cleanString(body.service_name, 200),
      amount_bdt: finiteAmount(body.amount_bdt ?? 0) ?? 0,
      paid_bdt: Math.min(finiteAmount(body.paid_bdt ?? 0) ?? 0, finiteAmount(body.amount_bdt ?? 0) ?? 0),
      status,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ invoice: data });
}

export async function PATCH(request: Request) {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));
  if (!isUuid(body.id)) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const updates: Record<string, unknown> = {};
  const status = oneOf(body.status, ["quote", "unpaid", "partial", "paid"] as const);
  if (status) updates.status = status;
  const paid = finiteAmount(body.paid_bdt);
  if (paid !== null) updates.paid_bdt = paid;

  const { error } = await supabase
    .from("invoices")
    .update(updates)
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
