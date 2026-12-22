import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";
import { InvoicesClient } from "./invoices-client";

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

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ tab?: string; filter?: string }> }) {
  const sp = await searchParams;
  const { supabase, merchant } = await getMerchant();

  const { data: dbRows } = await supabase
    .from("invoices")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const mappedInvoices =
    dbRows && dbRows.length > 0
      ? dbRows
          .filter((r) => r.status !== "quote")
          .map((r) => {
            const total = Number(r.amount_bdt ?? 0);
            const paid = Number(r.paid_bdt ?? 0);
            return {
              id: r.id,
              invoiceNumber: r.invoice_number,
              customer: r.customer_name,
              phone: r.customer_phone || "+880 1700-000000",
              service: r.service_name,
              issuedDate: new Date(r.created_at).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              }),
              dueDate: r.due_date || "On service",
              totalAmount: total,
              advancePaid: paid,
              dueAmount: Math.max(0, total - paid),
              status: (r.status as "paid" | "partial" | "unpaid") || "unpaid",
            };
          })
      : [];

  const mappedQuotes = (dbRows ?? [])
    .filter((r) => r.status === "quote")
    .map((r) => ({
      id: r.id,
      quoteNumber: r.invoice_number,
      customer: r.customer_name,
      phone: r.customer_phone || "",
      service: r.service_name,
      issuedDate: new Date(r.created_at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
      expiryDate: r.due_date || "Not set",
      amount: Number(r.amount_bdt ?? 0),
      status: "sent" as const,
    }));

  return (
    <div className="max-w-5xl">
      <InvoicesClient
        initialInvoices={mappedInvoices}
        initialQuotes={mappedQuotes}
        customerLabel={getVerticalLabels(merchant.business_type, await getLocale()).customer}
        serviceLabel={getVerticalLabels(merchant.business_type, await getLocale()).service}
        initialTab={sp.tab === "invoices" ? "invoices" : "quotes"}
        initialFilter={["all", "unpaid", "partial", "paid", "overdue"].includes(sp.filter ?? "") ? sp.filter! : "all"}
      />
    </div>
  );
}
