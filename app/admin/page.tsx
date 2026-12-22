import Link from "next/link";
import { Card, EmptyState, Notice, PageHeader, SetupRequired, Stat, StatusPill } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { ageLabel, formatBdt, formatDateTime, merchantRiskFlags } from "@/lib/admin";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError, paymentsEnabled } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Operate" title="Action Center" description="আজ যা করতে হবে, সেটাই সবার আগে।" /><SetupRequired message={setupError!} /></>;
  const pending = snapshot.orders.filter((order) => order.status === "pending");
  const openTickets = snapshot.tickets.filter((ticket) => ticket.status === "open");
  const expiring = snapshot.orders.filter((order) => order.status === "active" && order.expires_at && new Date(order.expires_at).getTime() - new Date(snapshot.generated_at).getTime() < 7 * 86400000 && new Date(order.expires_at).getTime() > new Date(snapshot.generated_at).getTime());
  const riskyMerchants = snapshot.merchants.map((merchant) => ({ merchant, flags: merchantRiskFlags(merchant) })).filter((item) => item.flags.length > 0).slice(0, 8);
  const queue = [
    ...pending.map((order) => ({ title: `${order.merchant_name} · ${order.plan_id} order`, detail: `${formatBdt(order.amount_bdt)} · ${ageLabel(order.submitted_at)} old · Payment OFF থাকলে approval blocked`, href: `/admin/orders?order=${order.id}`, status: "pending" })),
    ...openTickets.map((ticket) => ({ title: ticket.subject, detail: `${ticket.merchant_name} · ${ticket.priority} · ${ageLabel(ticket.created_at)} old`, href: `/admin/support?ticket=${ticket.id}`, status: ticket.priority })),
    ...expiring.map((order) => ({ title: `${order.merchant_name} subscription expiring`, detail: `Expires ${formatDateTime(order.expires_at)}`, href: "/admin/subscriptions?view=expiring", status: "active" })),
  ].slice(0, 12);
  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader eyebrow="Operate · আজকের কাজ" title="Action Center" description="Queue আগে, KPI পরে। এখানে শুধু real database থেকে আসা actionable কাজ দেখানো হয়; Payment OFF থাকায় fake MRR/ARR দেখানো হয় না।" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Pending orders" value={snapshot.counts.pending_orders || 0} detail={`${formatBdt(snapshot.counts.pending_value_bdt)} pending intent value`} href="/admin/orders?view=pending" />
        <Stat label="Open support" value={snapshot.counts.open_tickets || 0} detail="Merchant support ticket যেগুলো এখনো open" href="/admin/support" />
        <Stat label="Merchants" value={snapshot.counts.merchants || 0} detail={`${snapshot.counts.active_paid || 0} active paid subscription`} href="/admin/merchants" />
        <Stat label="30d activity" value={`${snapshot.counts.bookings_30d || 0} bookings`} detail={`${snapshot.counts.enquiries_30d || 0} enquiries in last 30 days`} href="/admin/activation" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b border-white/[0.07] p-5"><h2 className="font-bold text-white">আজ যা করতে হবে</h2><p className="mt-1 text-sm text-zinc-500">সবচেয়ে পুরোনো ও গুরুত্বপূর্ণ কাজ আগে দেখুন।</p></div>
          {queue.length === 0 ? <div className="p-5"><EmptyState title="All clear" detail={`এই মুহূর্তে pending order, open ticket বা expiring subscription queue নেই। Last checked ${formatDateTime(snapshot.generated_at)}.`} /></div> : (
            <div className="divide-y divide-white/[0.06]">{queue.map((item, index) => (
              <Link key={`${item.href}-${index}`} href={item.href} className="flex min-h-16 items-center justify-between gap-4 p-5 transition hover:bg-white/[0.03]">
                <span><span className="block font-semibold text-zinc-100">{item.title}</span><span className="mt-1 block text-sm text-zinc-500">{item.detail}</span></span>
                <StatusPill value={item.status} />
              </Link>
            ))}</div>
          )}
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-bold text-white">Payment readiness</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-zinc-500">App payment gate</dt><dd><StatusPill value={paymentsEnabled ? "enabled" : "pending"} /></dd></div>
              <div className="flex justify-between gap-4"><dt className="text-zinc-500">Database payment gate</dt><dd><StatusPill value={snapshot.payments_enabled_db ? "enabled" : "pending"} /></dd></div>
              <div className="flex justify-between gap-4"><dt className="text-zinc-500">Verified collected</dt><dd className="nums font-semibold text-white">{formatBdt(snapshot.counts.verified_collected_bdt)}</dd></div>
            </dl>
            <Link href="/admin/settings" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-white/10 px-4 text-sm font-semibold hover:bg-white/[0.04]">Readiness checklist দেখুন</Link>
          </Card>
          <Card className="p-5">
            <h2 className="font-bold text-white">Merchant risk signals</h2>
            {riskyMerchants.length === 0 ? <p className="mt-3 text-sm text-zinc-500">কোনো explainable risk signal নেই।</p> : (
              <div className="mt-4 space-y-3">{riskyMerchants.map(({ merchant, flags }) => (
                <Link key={merchant.id} href={`/admin/merchants/${merchant.id}`} className="block rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 hover:border-brass-500/30">
                  <span className="font-semibold text-zinc-100">{merchant.name}</span>
                  <span className="mt-1 block text-xs leading-5 text-zinc-500">{flags.slice(0, 3).join(" · ")}</span>
                </Link>
              ))}</div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
