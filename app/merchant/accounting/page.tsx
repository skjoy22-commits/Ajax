import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AccountingClient } from "./accounting-client";

async function getMerchant() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function AccountingPage() {
  const { supabase, merchant } = await getMerchant();

  const { data: dbEntries } = await supabase
    .from("ledger_entries")
    .select("id, description, entry_type, channel, raw_amount, status, created_at")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const ledgerRecords =
    dbEntries && dbEntries.length > 0
      ? dbEntries.map((row) => {
          const amt = Number(row.raw_amount ?? 0);
          const sign = amt >= 0 ? "+" : "-";
          return {
            id: row.id,
            date: new Date(row.created_at).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            }),
            desc: row.description,
            type: row.entry_type,
            channel: row.channel,
            amount: `${sign} ৳ ${Math.abs(amt).toLocaleString()}`,
            rawAmount: amt,
            status: row.status,
          };
        })
      : [];

  return (
    <div className="max-w-5xl">
      <AccountingClient initialRecords={ledgerRecords} />
    </div>
  );
}
