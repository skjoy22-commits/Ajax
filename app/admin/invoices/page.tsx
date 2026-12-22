import Link from "next/link";
import { Card, EmptyState, PageHeader, SetupRequired, Stat, StatusPill, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { formatBdt, formatDateTime } from "@/lib/admin";

function maskName(value: string) {
  const parts = value.trim().split(/\s+/);
  return parts.length ? `${parts[0]}${parts.length > 1 ? " •••" : ""}` : "—";
}
export default async function InvoicesPage() {
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Grow" title="Invoices & Ledger" description="Merchant invoice ও credit ledger।" /><SetupRequired message={setupError!} /></>;
  const invoiceTotal = snapshot.invoices.reduce((sum, invoice) => sum + Number(invoice.amount_bdt || 0), 0);
  const paidTotal = snapshot.invoices.reduce((sum, invoice) => sum + Number(invoice.paid_bdt || 0), 0);
  return (
    <>
      <PageHeader eyebrow="Grow" title="Invoices & Ledger" description="এগুলো merchant-এর customer invoice; Ajax subscription receipt আলাদা করে এখনো modelled নয়। Customer name masked থাকে।" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Invoices shown" value={snapshot.invoices.length} detail="Latest 300 records" />
        <Stat label="Invoice value" value={formatBdt(invoiceTotal)} detail="Shown records only" />
        <Stat label="Paid against invoices" value={formatBdt(paidTotal)} detail="Merchant-collected, Ajax revenue নয়" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b border-white/[0.07] p-5"><h2 className="font-bold text-white">Merchant invoices</h2></div>
          {snapshot.invoices.length === 0 ? <div className="p-5"><EmptyState title="কোনো invoice নেই" detail="Merchant invoice তৈরি হলে এখানে দেখা যাবে।" /></div> : (
            <div className="overflow-x-auto"><table className={tableClass}><thead><tr><th className={thClass}>Invoice</th><th className={thClass}>Merchant</th><th className={thClass}>Customer</th><th className={thClass}>Amount</th><th className={thClass}>Status</th><th className={thClass}>Created</th></tr></thead>
            <tbody className="divide-y divide-white/[0.06]">{snapshot.invoices.map((invoice) => <tr key={invoice.id}><td data-label="Invoice" className={tdClass}>{invoice.invoice_number}</td><td data-label="Merchant" className={tdClass}><Link href={`/admin/merchants/${invoice.merchant_id}`} className="font-semibold text-white hover:text-brass-300">{invoice.merchant_name}</Link></td><td data-label="Customer" className={tdClass}>{maskName(invoice.customer_name)}</td><td data-label="Amount" className={`${tdClass} nums`}>{formatBdt(invoice.paid_bdt)} / {formatBdt(invoice.amount_bdt)}</td><td data-label="Status" className={tdClass}><StatusPill value={invoice.status} /></td><td data-label="Created" className={tdClass}>{formatDateTime(invoice.created_at)}</td></tr>)}</tbody></table></div>
          )}
        </Card>
        <Card className="h-fit p-5">
          <h2 className="font-bold text-white">Credit ledger</h2>
          {snapshot.credit_ledger.length === 0 ? <p className="mt-3 text-sm text-zinc-500">Credit ledger entry এখনো নেই।</p> : (
            <div className="mt-4 space-y-3">{snapshot.credit_ledger.slice(0, 20).map((entry, index) => (
              <div key={String(entry.id || index)} className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-sm font-semibold text-zinc-100">{String(entry.merchant_name || "Merchant")} · {Number(entry.delta || 0) > 0 ? "+" : ""}{String(entry.delta || 0)} credits</p>
                <p className="mt-1 text-xs text-zinc-500">{String(entry.reason || "—")} · balance {String(entry.balance_after || "—")} · {formatDateTime(String(entry.created_at || ""))}</p>
              </div>
            ))}</div>
          )}
        </Card>
      </div>
    </>
  );
}
