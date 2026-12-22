import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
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
  const merchant = await getActiveMerchant(supabase, user.email.toLowerCase());
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function AccountingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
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
      <AccountingClient initialRecords={ledgerRecords} initialTab={["ledger", "accounts", "reports"].includes(sp.tab ?? "") ? (sp.tab as "ledger" | "accounts" | "reports") : "overview"} />
    </div>
  );
}
