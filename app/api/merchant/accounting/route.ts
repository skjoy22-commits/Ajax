import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString, finiteAmount, oneOf } from "@/lib/api-validation";

async function getAuth() {
  const access = await getMerchantApiAccess("accounting");
  return access;
}

export async function GET() {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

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
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));

  if (body.kind === "account") {
    const { data, error } = await supabase
      .from("financial_accounts")
      .insert({
        merchant_id: merchant.id,
        name: cleanString(body.name, 120) || "New Account",
        account_type: ["bank", "mfs", "cash"].includes(body.account_type) ? body.account_type : "mfs",
        account_number: cleanString(body.account_number, 64),
        balance_bdt: finiteAmount(body.balance_bdt ?? 0) ?? 0,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
    return NextResponse.json({ account: data });
  }

  const { data, error } = await supabase
    .from("ledger_entries")
    .insert({
      merchant_id: merchant.id,
      description: cleanString(body.description, 240) || "Manual Transaction",
      entry_type: oneOf(body.entry_type, ["Credit", "Debit", "Income", "Expense"] as const) ?? "Credit",
      channel: cleanString(body.channel, 40) || "Cash",
      raw_amount: finiteAmount(body.raw_amount ?? 0) ?? 0,
      status: "Settled",
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ entry: data });
}
