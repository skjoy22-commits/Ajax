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

  const [{ data: entries }, { data: accounts }] = await Promise.all([
    supabase
      .from("ledger_entries")
      .select("*")
      .eq("merchant_id", merchant.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("financial_accounts")
      .select("*")
      .eq("merchant_id", merchant.id)
      .order("created_at", { ascending: false }),
  ]);

  return NextResponse.json({ entries: entries ?? [], accounts: accounts ?? [] });
}

export async function POST(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));

  if (body.kind === "account") {
    const { data, error } = await supabase
      .from("financial_accounts")
      .insert({
        merchant_id: merchant.id,
        name: String(body.name || "New Account").trim(),
        account_type: ["bank", "mfs", "cash"].includes(body.account_type) ? body.account_type : "mfs",
        account_number: String(body.account_number || "").trim(),
        balance_bdt: Number(body.balance_bdt ?? 0),
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ account: data });
  }

  const { data, error } = await supabase
    .from("ledger_entries")
    .insert({
      merchant_id: merchant.id,
      description: String(body.description || "Manual Transaction").trim(),
      entry_type: String(body.entry_type || "Credit"),
      channel: String(body.channel || "Cash"),
      raw_amount: Number(body.raw_amount ?? 0),
      status: "Settled",
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ entry: data });
}
