import Link from "next/link";
import { Card, PageHeader, SetupRequired, Stat } from "@/components/admin/ui";
import { getAdminSnapshot, paymentReadiness } from "@/lib/admin-data";
import { formatBdt } from "@/lib/admin";

export default async function RevenuePage() {
  const { snapshot, setupError, paymentsEnabled } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Grow" title="Revenue Pipeline" description="Payment-off honest revenue view।" /><SetupRequired message={setupError!} /></>;
  if (!["owner", "ops"].includes(snapshot.actor.role)) return <><PageHeader eyebrow="Protect" title="Revenue Pipeline" description="এই operational configuration শুধু Owner/Ops দেখতে পারবেন।" /></>;
  const readiness = paymentReadiness(paymentsEnabled, snapshot);
  const pendingByPlan = snapshot.plans.map((plan) => ({
    plan,
    pending: snapshot.orders.filter((order) => order.plan_id === plan.id && order.status === "pending"),
    active: snapshot.orders.filter((order) => order.plan_id === plan.id && order.status === "active" && order.verified),
  }));
  return (
    <>
      <PageHeader eyebrow="Grow" title="Revenue Pipeline" description="Payment OFF থাকায় MRR/ARR/LTV headline দেখানো হয় না। এখানে verified collected, pending intent, plan mix ও launch readiness আলাদা করে দেখানো হয়।" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Verified collected" value={formatBdt(snapshot.counts.verified_collected_bdt)} detail="Verified active/expired subscription amount" />
        <Stat label="Pending intent" value={formatBdt(snapshot.counts.pending_value_bdt)} detail={`${snapshot.counts.pending_orders || 0} pending order`} href="/admin/orders?view=pending" />
        <Stat label="Active paid" value={snapshot.counts.active_paid || 0} detail="Verified and unexpired" href="/admin/subscriptions" />
        <Stat label="Merchants" value={snapshot.counts.merchants || 0} detail="Free + paid businesses" href="/admin/merchants" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <h2 className="font-bold text-white">Plan pipeline</h2>
          <div className="mt-4 space-y-3">{pendingByPlan.map(({ plan, pending, active }) => (
            <div key={plan.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.07] p-4">
              <div><p className="font-bold capitalize text-white">{plan.id}</p><p className="text-sm text-zinc-500">{formatBdt(plan.price_bdt)}/month</p></div>
              <div className="flex gap-6 text-sm"><span><strong className="nums text-white">{active.length}</strong><span className="block text-xs text-zinc-500">active verified</span></span><span><strong className="nums text-white">{pending.length}</strong><span className="block text-xs text-zinc-500">pending intent</span></span></div>
            </div>
          ))}</div>
          <p className="mt-4 text-sm leading-6 text-zinc-500">Cohort, churn, ARPU ও LTV এখন small-N অবস্থায় unstable; payment launch ও যথেষ্ট paid history হলে যোগ করা উচিত।</p>
        </Card>
        <Card className="h-fit p-5">
          <h2 className="font-bold text-white">Payment launch readiness</h2>
          <dl className="mt-4 space-y-3 text-sm">
            {[["App gate", readiness.appPaymentsEnabled], ["Database gate", readiness.dbPaymentsEnabled], ["Manual number configured", readiness.manualNumberConfigured], ["bKash checkout configured", readiness.bkashCheckoutConfigured], ["Secret encryption key", readiness.encryptionKeyConfigured]].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-4"><dt className="text-zinc-500">{label}</dt><dd className={value ? "font-semibold text-emerald-300" : "font-semibold text-amber-300"}>{value ? "Configured / ON" : "Not ready / OFF"}</dd></div>
            ))}
          </dl>
          <Link href="/admin/settings" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-white/10 px-4 text-sm font-semibold hover:bg-white/[0.04]">Settings checklist</Link>
        </Card>
      </div>
    </>
  );
}
