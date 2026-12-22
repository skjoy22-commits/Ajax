import Link from "next/link";
import { updateSupport } from "@/app/admin/actions";
import { Card, EmptyState, Notice, PageHeader, SetupRequired, StatusPill, buttonClass, inputClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { ageLabel, canPerform, formatDateTime, maskEmail } from "@/lib/admin";

const views = ["open", "urgent", "billing", "technical", "resolved", "all"] as const;
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ view?: string; ticket?: string; success?: string; error?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Operate" title="Support Inbox" description="Merchant support operations।" /><SetupRequired message={setupError!} /></>;
  const view = views.includes(sp.view as typeof views[number]) ? sp.view! : "open";
  const tickets = snapshot.tickets.filter((ticket) => view === "all" ? true : view === "urgent" ? ticket.priority === "urgent" && ticket.status === "open" : view === "billing" || view === "technical" ? ticket.category === view : ticket.status === view);
  const selected = snapshot.tickets.find((ticket) => ticket.id === sp.ticket) || tickets[0] || null;
  const merchant = selected ? snapshot.merchants.find((item) => item.id === selected.merchant_id) : null;
  const canManage = canPerform(snapshot.actor.role, "support.manage");
  const viewCount = (item: string) => snapshot.tickets.filter((ticket) => item === "all" ? true : item === "urgent" ? ticket.priority === "urgent" && ticket.status === "open" : item === "billing" || item === "technical" ? ticket.category === item : ticket.status === item).length;
  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader eyebrow="Operate" title="Support Inbox" description="Queue, thread এবং merchant context একসঙ্গে। Internal note merchant দেখতে পাবে না; admin reply merchant support page-এ দেখা যাবে।" />
      <div className="ax-tabs">{views.map((item) => <Link key={item} href={`/admin/support?view=${item}`} className={`ax-tab${view === item ? " is-active" : ""}`}>{item}<span className="ax-tab-count">{viewCount(item)}</span></Link>)}</div>
      <div className="grid gap-[14px] xl:grid-cols-[0.9fr_1.35fr_0.75fr]">
        <Card className="h-fit overflow-hidden">
          {tickets.length === 0 ? <div className="p-5"><EmptyState title="এই queue খালি" detail="এই view-তে কোনো ticket নেই।" /></div> : (
            <div className="divide-y divide-white/[0.06]">{tickets.map((ticket) => (
              <Link key={ticket.id} href={`/admin/support?view=${view}&ticket=${ticket.id}`} className={`block p-4 hover:bg-white/[0.03] ${selected?.id === ticket.id ? "bg-brass-500/[0.06]" : ""}`}>
                <span className="flex items-start justify-between gap-3"><span className="font-semibold text-zinc-100">{ticket.subject}</span><StatusPill value={ticket.priority} /></span>
                <span className="mt-1 block text-xs text-zinc-500">{ticket.merchant_name} · {ticket.category} · {ageLabel(ticket.created_at)} old</span>
              </Link>
            ))}</div>
          )}
        </Card>
        {selected ? (
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-xl font-bold text-white">{selected.subject}</h2><p className="mt-1 text-sm text-zinc-500">{selected.merchant_name} · {formatDateTime(selected.created_at)}</p></div>
              <StatusPill value={selected.status} />
            </div>
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl bg-white/[0.03] p-4"><p className="text-xs font-bold uppercase tracking-wider text-zinc-500">Merchant message</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-200">{selected.message}</p></div>
              {selected.messages.map((message) => (
                <div key={message.id} className={`rounded-2xl p-4 ${message.author_type === "internal" ? "border border-amber-400/20 bg-amber-400/[0.07]" : "bg-brass-500/[0.07]"}`}>
                  <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">{message.author_type === "internal" ? "Internal note · merchant দেখবে না" : "Admin reply"} · {maskEmail(message.author_email)} · {formatDateTime(message.created_at)}</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-200">{message.body}</p>
                </div>
              ))}
            </div>
            <form action={updateSupport} className="mt-6 space-y-4 border-t border-white/[0.07] pt-5">
              <input type="hidden" name="ticket_id" value={selected.id} />
              <input type="hidden" name="return_to" value={`/admin/support?view=${view}&ticket=${selected.id}`} />
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-semibold text-zinc-200">Status<select name="status" defaultValue={selected.status} className={`${inputClass} mt-2`}><option value="open">Open</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select></label>
                <label className="text-sm font-semibold text-zinc-200">Priority<select name="priority" defaultValue={selected.priority} className={`${inputClass} mt-2`}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                <label className="text-sm font-semibold text-zinc-200">Assigned to<input name="assigned_to" defaultValue={selected.assigned_to || ""} placeholder="Admin email/name" className={`${inputClass} mt-2`} /></label>
              </div>
              <label className="block text-sm font-semibold text-zinc-200">Reply to merchant<textarea name="reply" rows={4} maxLength={5000} placeholder="স্পষ্ট, সহায়ক উত্তর লিখুন" className={`${inputClass} mt-2`} /></label>
              <label className="block text-sm font-semibold text-amber-200">Internal note<textarea name="internal_note" rows={3} maxLength={5000} placeholder="শুধু admin team দেখবে" className={`${inputClass} mt-2 border-amber-400/20`} /></label>
              <button disabled={!canManage} className={`${buttonClass} ax-sticky-action w-full`}>Save support update</button>
              {!canManage ? <p className="text-xs text-zinc-500">আপনার role-এ support manage permission নেই।</p> : null}
            </form>
          </Card>
        ) : <EmptyState title="Ticket নির্বাচন করুন" detail="Queue থেকে একটি ticket খুলুন।" />}
        <Card className="h-fit p-5">
          <h2 className="font-bold text-white">Merchant context</h2>
          {merchant ? (
            <dl className="mt-4 space-y-3 text-sm">
              {[["Business", merchant.name], ["Plan", merchant.plan_id], ["Owner", maskEmail(merchant.owner_email)], ["Bookings", String(merchant.bookings_count)], ["Credits", merchant.credit_balance.toLocaleString()], ["Open tickets", String(merchant.open_tickets)]].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4"><dt className="text-zinc-500">{label}</dt><dd className="font-semibold capitalize text-zinc-100">{value}</dd></div>
              ))}
            </dl>
          ) : <p className="mt-3 text-sm text-zinc-500">Merchant context পাওয়া যায়নি।</p>}
          {merchant ? <Link href={`/admin/merchants/${merchant.id}`} className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-brass-300">Merchant 360 →</Link> : null}
          <div className="mt-5 border-t border-white/[0.07] pt-4 text-sm leading-6 text-zinc-500">
            SLA clock এখনো policy-configured নয়; ticket age দেখানো হচ্ছে, fake SLA breach claim করা হচ্ছে না।
          </div>
        </Card>
      </div>
    </>
  );
}
