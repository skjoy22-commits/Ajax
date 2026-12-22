import Link from "next/link";
import { decideOrder } from "@/app/admin/actions";
import { Card, EmptyState, Notice, PageHeader, SetupRequired, StatusPill, buttonClass, inputClass, secondaryButtonClass, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { RevealOrderPii } from "@/components/admin/reveal-order-pii";
import { ageLabel, canPerform, formatBdt, formatDateTime, maskEmail, maskPhone, maskTrxId, orderRiskChecks } from "@/lib/admin";

const views = ["pending", "needs-review", "active", "rejected", "expired", "all"] as const;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; order?: string; success?: string; error?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError, paymentsEnabled } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Operate" title="Subscription Orders" description="Manual payment verification ও reconciliation queue।" /><SetupRequired message={setupError!} /></>;
  const view = views.includes(sp.view as typeof views[number]) ? sp.view! : "pending";
  const q = (sp.q || "").trim().toLowerCase();
  const orders = snapshot.orders.filter((order) => {
    const inView = view === "all" ? true : view === "needs-review"
      ? order.status === "pending" && orderRiskChecks(order).some((check) => check.state === "fail")
      : order.status === view;
    const haystack = `${order.merchant_name} ${order.merchant_slug} ${order.plan_id} ${order.status} ${order.trx_id || ""}`.toLowerCase();
    return inView && (!q || haystack.includes(q));
  }).sort((a, b) => new Date(a.submitted_at || 0).getTime() - new Date(b.submitted_at || 0).getTime());
  const selected = snapshot.orders.find((order) => order.id === sp.order) || orders[0] || null;
  const canDecide = canPerform(snapshot.actor.role, "orders.decide");
  const viewCount = (item: string) => item === "all" ? snapshot.orders.length
    : item === "needs-review" ? snapshot.orders.filter((o) => o.status === "pending" && orderRiskChecks(o).some((c) => c.state === "fail")).length
    : snapshot.orders.filter((o) => o.status === item).length;
  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader eyebrow="Operate · Money queue" title="Subscription Orders" description="Expected বনাম claimed amount, TrxID/sender risk check এবং reason-coded rejectসহ reconciliation workflow। Payment OFF থাকলে approval server ও database দুই জায়গাতেই blocked।" />
      <div className="ax-tabs">
        {views.map((item) => <Link key={item} href={`/admin/orders?view=${item}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`ax-tab${view === item ? " is-active" : ""}`}>{item.replace("-", " ")}<span className="ax-tab-count">{viewCount(item)}</span></Link>)}
      </div>
      <form className="ax-toolbar" style={{ maxWidth: 560 }} action="/admin/orders">
        <input type="hidden" name="view" value={view} />
        <input name="q" defaultValue={sp.q || ""} placeholder="Merchant, plan বা TrxID খুঁজুন" className={inputClass} aria-label="Search orders" />
        <button className={secondaryButtonClass}>Search</button>
      </form>
      <div className="ax-cols-2" style={{ gridTemplateColumns: undefined }}>
        <Card className="overflow-hidden">
          {orders.length === 0 ? <div className="p-5"><EmptyState title="এই view-তে কোনো order নেই" detail="Filter/search বদলে দেখুন। Payment OFF থাকায় নতুন paid order আসার কথা নয়।" /></div> : (
            <div className="overflow-x-auto"><table className={tableClass}>
              <thead><tr><th className={thClass}>Age</th><th className={thClass}>Merchant</th><th className={thClass}>Plan / Amount</th><th className={thClass}>Method</th><th className={thClass}>TrxID</th><th className={thClass}>Risk</th><th className={thClass}>Status</th></tr></thead>
              <tbody className="divide-y divide-white/[0.06]">{orders.map((order) => {
                const fails = orderRiskChecks(order).filter((check) => check.state === "fail").length;
                return <tr key={order.id} className={selected?.id === order.id ? "is-selected" : ""}>
                  <td data-label="Age" className={tdClass}>{ageLabel(order.submitted_at)}</td>
                  <td data-label="Merchant" className={tdClass}><Link className="font-semibold text-white hover:text-brass-300" href={`/admin/orders?view=${view}&order=${order.id}`}>{order.merchant_name}</Link><span className="block text-xs text-zinc-500">{maskEmail(order.owner_email)}</span></td>
                  <td data-label="Plan / Amount" className={tdClass}><span className="capitalize">{order.plan_id}</span><span className="nums block text-xs text-zinc-500">{formatBdt(order.amount_bdt)}</span></td>
                  <td data-label="Method" className={tdClass}>{order.payment_method || "—"}<span className="block text-xs text-zinc-500">{maskPhone(order.sender_msisdn)}</span></td>
                  <td data-label="TrxID" className={`${tdClass} font-mono text-xs`}>{maskTrxId(order.trx_id)}</td>
                  <td data-label="Risk" className={tdClass}>{fails ? <StatusPill value="fail" /> : <StatusPill value="pass" />}</td>
                  <td data-label="Status" className={tdClass}><StatusPill value={order.status} /></td>
                </tr>;
              })}</tbody>
            </table></div>
          )}
        </Card>
        {selected ? (
          <Card className="h-fit p-5 xl:sticky xl:top-32">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0"><p className="text-xs uppercase tracking-wider text-zinc-500">Order detail</p><h2 className="mt-1 text-xl font-bold text-white">{selected.merchant_name}</h2><p className="mt-1 text-sm text-zinc-500">{maskEmail(selected.owner_email)} · current {selected.merchant_active_plan}</p></div>
              <StatusPill value={selected.status} />
            </div>
            <dl className="ax-kv" style={{ marginTop: 18 }} aria-label="Expected versus claimed">
              {[["Plan", selected.plan_id], ["Expected (locked)", formatBdt(selected.expected_amount_bdt)], ["Recorded", formatBdt(selected.amount_bdt)], ["Method", selected.payment_method || "—"], ["Sender", maskPhone(selected.sender_msisdn)], ["TrxID", maskTrxId(selected.trx_id)], ["Submitted", formatDateTime(selected.submitted_at)], ["Expires", formatDateTime(selected.expires_at)]].map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            <h3 className="mt-6 font-bold text-white">Risk checks</h3>
            <div className="mt-3 space-y-2">{orderRiskChecks(selected).map((check) => (
              <div key={check.label} className="flex items-start justify-between gap-4 rounded-xl border border-white/[0.07] p-3">
                <span><span className="block text-sm font-semibold text-zinc-100">{check.label}</span><span className="mt-0.5 block text-xs leading-5 text-zinc-500">{check.detail}</span></span>
                <StatusPill value={check.state} />
              </div>
            ))}</div>
            {selected.rejection_reason ? <p className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">Rejection: {selected.rejection_reason}</p> : null}
            {canDecide ? <RevealOrderPii orderId={selected.id} /> : null}
            <Link href={`/admin/merchants/${selected.merchant_id}`} className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-brass-300 hover:text-brass-200">Merchant 360 খুলুন →</Link>
            {selected.status === "pending" ? (
              <div className="mt-5 space-y-4 border-t border-white/[0.07] pt-5">
                {selected.is_self_owned ? <p className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm leading-6 text-red-200">এটি আপনার নিজের merchant-এর order; self-approval/rejection database-এ blocked। অন্য Owner/Ops admin লাগবে।</p> : null}
                {!paymentsEnabled || !snapshot.payments_enabled_db ? <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm leading-6 text-amber-200">Payment OFF: approval/activation disabled। Reject শুধু cleanup হিসেবে reasonসহ করা যাবে।</p> : null}
                <form action={decideOrder} className="space-y-3">
                  <input type="hidden" name="order_id" value={selected.id} />
                  <input type="hidden" name="return_to" value={`/admin/orders?view=${view}&order=${selected.id}`} />
                  <input type="hidden" name="approve" value="1" />
                  <button disabled={!canDecide || selected.is_self_owned || !paymentsEnabled || !snapshot.payments_enabled_db} className={`${buttonClass} w-full`}>Approve & activate</button>
                </form>
                <form action={decideOrder} className="space-y-3">
                  <input type="hidden" name="order_id" value={selected.id} />
                  <input type="hidden" name="return_to" value={`/admin/orders?view=${view}&order=${selected.id}`} />
                  <input type="hidden" name="approve" value="0" />
                  <label className="block text-sm font-semibold text-zinc-200">Reject reason code
                    <select name="reason_code" required className={`${inputClass} mt-2`} defaultValue="">
                      <option value="" disabled>কারণ নির্বাচন করুন</option>
                      <option value="amount_mismatch">Amount mismatch</option>
                      <option value="trx_not_found">TrxID not found</option>
                      <option value="duplicate">Duplicate</option>
                      <option value="wrong_number">Wrong number</option>
                      <option value="fraud_suspected">Fraud suspected</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <textarea name="reason" rows={3} maxLength={500} placeholder="Merchant-visible সংক্ষিপ্ত ব্যাখ্যা" className={inputClass} />
                  <button disabled={!canDecide || selected.is_self_owned} className="ax-btn is-danger" style={{ width: "100%" }}>Reject order</button>
                </form>
                {!canDecide ? <p className="text-xs text-zinc-500">আপনার role-এ order decision permission নেই।</p> : null}
              </div>
            ) : null}
          </Card>
        ) : null}
      </div>
    </>
  );
}
