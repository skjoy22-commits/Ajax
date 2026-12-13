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
    .from("invoices")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ invoices: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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
      customer_name: String(body.customer_name).trim(),
      customer_phone: String(body.customer_phone ?? "").trim(),
      service_name: String(body.service_name).trim(),
      amount_bdt: Number(body.amount_bdt ?? 0),
      paid_bdt: Number(body.paid_bdt ?? 0),
      status,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ invoice: data });
}

export async function PATCH(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const updates: Record<string, unknown> = {};
  if (body.status) updates.status = body.status;
  if (typeof body.paid_bdt === "number") updates.paid_bdt = body.paid_bdt;

  const { error } = await supabase
    .from("invoices")
    .update(updates)
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
