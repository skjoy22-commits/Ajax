import Link from "next/link";
import { Card, EmptyState, PageHeader, SetupRequired, StatusPill, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { formatBdt, formatDateTime } from "@/lib/admin";

const views = ["active", "expiring", "pending", "expired", "cancelled", "rejected", "all"] as const;
export default async function SubscriptionsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Grow" title="Subscriptions" description="Subscription lifecycle।" /><SetupRequired message={setupError!} /></>;
  const view = views.includes(sp.view as typeof views[number]) ? sp.view! : "active";
  const rows = snapshot.orders.filter((order) => view === "all" ? true : view === "expiring"
    ? order.status === "active" && order.expires_at && new Date(order.expires_at).getTime() > new Date(snapshot.generated_at).getTime() && new Date(order.expires_at).getTime() - new Date(snapshot.generated_at).getTime() < 7 * 86400000
    : order.status === view);
  return (
    <>
      <PageHeader eyebrow="Grow" title="Subscriptions" description="Orders থেকে আলাদা lifecycle view: active period, expiry, scheduled change ও end-state। Grace/past-due policy এখনো owner decision বাকি, তাই fake state দেখানো হয় না।" />
      <div className="ax-tabs">{views.map((item) => <Link key={item} href={`/admin/subscriptions?view=${item}`} className={`ax-tab${view === item ? " is-active" : ""}`} aria-current={view === item ? "page" : undefined}>{item}</Link>)}</div>
      <Card className="overflow-hidden">
        {rows.length === 0 ? <div className="p-5"><EmptyState title="এই lifecycle state-এ কিছু নেই" detail="Payment OFF থাকায় active paid subscription কম থাকতে পারে।" /></div> : (
          <div className="overflow-x-auto"><table className={tableClass}><thead><tr><th className={thClass}>Merchant</th><th className={thClass}>Plan</th><th className={thClass}>Amount</th><th className={thClass}>Period</th><th className={thClass}>Scheduled</th><th className={thClass}>Status</th></tr></thead>
          <tbody className="divide-y divide-white/[0.06]">{rows.map((order) => <tr key={order.id}><td data-label="Merchant" className={tdClass}><Link href={`/admin/merchants/${order.merchant_id}`} className="font-semibold text-white hover:text-brass-300">{order.merchant_name}</Link></td><td data-label="Plan" className={`${tdClass} capitalize`}>{order.plan_id}</td><td data-label="Amount" className={`${tdClass} nums`}>{formatBdt(order.amount_bdt)}</td><td data-label="Period" className={tdClass}>{formatDateTime(order.started_at)} → {formatDateTime(order.expires_at)}</td><td data-label="Scheduled" className={tdClass}>{order.scheduled_plan_id || (order.cancel_at_period_end ? "Free at period end" : "—")}</td><td data-label="Status" className={tdClass}><StatusPill value={order.status} /></td></tr>)}</tbody></table></div>
        )}
      </Card>
    </>
  );
}
