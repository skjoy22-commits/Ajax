import Link from "next/link";
import { notFound } from "next/navigation";
import { manageMerchant } from "@/app/admin/actions";
import { Card, EmptyState, Notice, PageHeader, SetupRequired, Stat, StatusPill, buttonClass, inputClass, secondaryButtonClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { activationStage, canPerform, formatBdt, formatDateTime, maskEmail, maskTrxId, merchantRiskFlags } from "@/lib/admin";
import { getIndustryLabel, isIndustrySelected } from "@/lib/vertical";

export default async function MerchantDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Merchant 360" title="Merchant" description="Merchant detail" /><SetupRequired message={setupError!} /></>;
  const merchant = snapshot.merchants.find((item) => item.id === id);
  if (!merchant) notFound();
  const orders = snapshot.orders.filter((order) => order.merchant_id === id);
  const tickets = snapshot.tickets.filter((ticket) => ticket.merchant_id === id);
  const notes = snapshot.notes.filter((note) => note.merchant_id === id);
  const audit = snapshot.audit.filter((entry) => entry.merchant_id === id).slice(0, 20);
  const flags = merchantRiskFlags(merchant);
  const stage = activationStage(merchant);
  const canManage = canPerform(snapshot.actor.role, "merchants.manage");
  const checklist = [
    ["Industry selected", isIndustrySelected(merchant.business_type), getIndustryLabel(merchant.business_type, "bn")],
    ["Service added", merchant.services_count > 0, `${merchant.services_count} active service`],
    ["Booking hours set", merchant.hours_count > 0, `${merchant.hours_count} day(s) configured`],
    ["First enquiry", merchant.enquiries_count > 0, `${merchant.enquiries_count} enquiry`],
    ["First booking", merchant.bookings_count > 0, `${merchant.bookings_count} booking`],
    ["Paid plan", merchant.plan_id !== "free", merchant.plan_id],
  ] as const;
  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader eyebrow={`Merchant 360 · ${getIndustryLabel(merchant.business_type, "bn")}`} title={merchant.name}
        description={`${maskEmail(merchant.owner_email)} · /b/${merchant.slug} · joined ${formatDateTime(merchant.created_at)}`}
        action={<div className="flex flex-wrap gap-2"><StatusPill value={merchant.plan_id} /><StatusPill value={merchant.admin_status} /></div>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Activation" value={stage.label} detail={`Step ${stage.step} of 5`} />
        <Stat label="Bookings" value={merchant.bookings_count} detail={`${merchant.bookings_30d} in last 30 days`} />
        <Stat label="Enquiries / contacts" value={`${merchant.enquiries_count} / ${merchant.customers_count}`} detail="Real records in Ajax" />
        <Stat label="AI credits" value={merchant.credit_balance.toLocaleString()} detail={`${merchant.ai_credits_30d} used in 30 days · cap ${merchant.monthly_credit_cap.toLocaleString()}`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-bold text-white">Activation checklist</h2>
            <div className="mt-4 space-y-2">{checklist.map(([label, done, detail]) => (
              <div key={label} className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] p-3">
                <span><span className="block text-sm font-semibold text-zinc-100">{label}</span><span className="text-xs text-zinc-500">{detail}</span></span>
                <StatusPill value={done ? "pass" : "pending"} />
              </div>
            ))}</div>
          </Card>
          <Card className="p-5">
            <h2 className="font-bold text-white">Subscription & orders</h2>
            {orders.length === 0 ? <p className="mt-3 text-sm text-zinc-500">কোনো subscription order নেই; merchant Free entitlement-এ আছে।</p> : (
              <div className="mt-4 divide-y divide-white/[0.06]">{orders.map((order) => (
                <Link key={order.id} href={`/admin/orders?view=all&order=${order.id}`} className="flex min-h-14 items-center justify-between gap-4 py-3 hover:text-brass-300">
                  <span><span className="block font-semibold capitalize text-zinc-100">{order.plan_id} · {formatBdt(order.amount_bdt)}</span><span className="text-xs text-zinc-500">TrxID {maskTrxId(order.trx_id)} · {formatDateTime(order.submitted_at)}</span></span>
                  <StatusPill value={order.status} />
                </Link>
              ))}</div>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="font-bold text-white">Support history</h2>
            {tickets.length === 0 ? <p className="mt-3 text-sm text-zinc-500">কোনো support ticket নেই।</p> : (
              <div className="mt-4 space-y-3">{tickets.map((ticket) => (
                <Link key={ticket.id} href={`/admin/support?ticket=${ticket.id}`} className="block rounded-xl border border-white/[0.07] p-3 hover:border-brass-500/30">
                  <span className="font-semibold text-zinc-100">{ticket.subject}</span>
                  <span className="mt-1 block text-xs text-zinc-500">{ticket.status} · {ticket.priority} · {formatDateTime(ticket.created_at)}</span>
                </Link>
              ))}</div>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="font-bold text-white">Timeline / audit</h2>
            {audit.length === 0 ? <p className="mt-3 text-sm text-zinc-500">এই merchant-এর audit entry এখনো নেই।</p> : (
              <div className="mt-4 space-y-3">{audit.map((entry) => (
                <div key={entry.id} className="border-l-2 border-brass-500/40 pl-4">
                  <p className="text-sm font-semibold text-zinc-100">{entry.action.replaceAll("_", " ")}</p>
                  <p className="text-xs text-zinc-500">{maskEmail(entry.actor)} · {formatDateTime(entry.created_at)}</p>
                </div>
              ))}</div>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-bold text-white">Risk signals</h2>
            {flags.length === 0 ? <p className="mt-3 text-sm text-zinc-500">কোনো risk signal নেই।</p> : <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-zinc-300">{flags.map((flag) => <li key={flag}>{flag}</li>)}</ul>}
            <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <p className="font-semibold text-zinc-100">View as merchant</p>
              <p className="mt-1 text-sm leading-6 text-zinc-500">Unsafe impersonation চালু করা হয়নি। Read-only, time-boxed, reason-required backend policy তৈরি হলে এখানে চালু হবে।</p>
              <button disabled className={`${secondaryButtonClass} mt-3 w-full`}>View as disabled</button>
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="font-bold text-white">Internal notes & tags</h2>
            {notes.length === 0 ? <p className="mt-3 text-sm text-zinc-500">কোনো internal note নেই।</p> : (
              <div className="mt-4 space-y-3">{notes.map((note) => <div key={note.id} className="rounded-xl bg-white/[0.03] p-3"><p className="text-sm leading-6 text-zinc-200">{note.body}</p><p className="mt-1 text-xs text-zinc-500">{maskEmail(note.author_email)} · {formatDateTime(note.created_at)}</p></div>)}</div>
            )}
            <form action={manageMerchant} className="mt-5 space-y-3">
              <input type="hidden" name="merchant_id" value={merchant.id} /><input type="hidden" name="action" value="note" />
              <input type="hidden" name="return_to" value={`/admin/merchants/${merchant.id}`} />
              <textarea name="note" rows={3} maxLength={2000} required placeholder="Internal note লিখুন" className={inputClass} />
              <button disabled={!canManage} className={`${buttonClass} w-full`}>Add note</button>
            </form>
            <form action={manageMerchant} className="mt-4 space-y-3">
              <input type="hidden" name="merchant_id" value={merchant.id} /><input type="hidden" name="action" value="tags" />
              <input type="hidden" name="return_to" value={`/admin/merchants/${merchant.id}`} />
              <input name="tags" defaultValue={merchant.tags.join(", ")} placeholder="vip, beta, at-risk" className={inputClass} aria-label="Merchant tags" />
              <button disabled={!canManage} className={`${secondaryButtonClass} w-full`}>Save tags</button>
            </form>
          </Card>
          <Card className="border-red-400/15 p-5">
            <h2 className="font-bold text-white">{merchant.admin_status === "suspended" ? "Reactivate merchant" : "Suspend merchant"}</h2>
            <p className="mt-2 text-sm leading-6 text-zinc-500">Suspend করলে নতুন booking/enquiry database trigger দিয়ে blocked হবে; existing data retained থাকবে, merchant login বন্ধ হবে না।</p>
            {merchant.suspended_reason ? <p className="mt-3 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{merchant.suspended_reason}</p> : null}
            <form action={manageMerchant} className="mt-4 space-y-3">
              <input type="hidden" name="merchant_id" value={merchant.id} />
              <input type="hidden" name="action" value={merchant.admin_status === "suspended" ? "reactivate" : "suspend"} />
              <input type="hidden" name="return_to" value={`/admin/merchants/${merchant.id}`} />
              {merchant.admin_status !== "suspended" ? <textarea name="reason" rows={3} required minLength={3} maxLength={500} placeholder="Suspend করার কারণ আবশ্যক" className={inputClass} /> : null}
              <button disabled={!canManage} className="min-h-11 w-full rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm font-bold text-red-200 disabled:opacity-45">
                {merchant.admin_status === "suspended" ? "Reactivate" : "Suspend new bookings/enquiries"}
              </button>
            </form>
          </Card>
        </div>
      </div>
      {orders.length === 0 && tickets.length === 0 ? <div className="mt-6"><EmptyState title="Merchant এখনো early stage-এ" detail="Activation checklist ধরে setup সম্পূর্ণ করতে সাহায্য করুন; fake activity দেখানো হয়নি।" /></div> : null}
    </>
  );
}
