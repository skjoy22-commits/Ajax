import Link from "next/link";
import { Card, EmptyState, PageHeader, SetupRequired, Stat, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";

export default async function UsagePage() {
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Grow" title="Usage & Credits" description="AI/SMS/WhatsApp usage ও abuse signal।" /><SetupRequired message={setupError!} /></>;
  const low = snapshot.merchants.filter((merchant) => merchant.credit_balance <= 25);
  return (
    <>
      <PageHeader eyebrow="Grow" title="Usage & Credits" description="Real usage aggregates। Provider cost data না থাকায় invented cost দেখানো হয় না; cost mapping owner decision-এর পর যোগ হবে।" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="AI credits 30d" value={snapshot.usage.ai_credits_30d.toLocaleString()} detail={`${snapshot.usage.ai_events_30d} AI events`} />
        <Stat label="SMS sent 30d" value={snapshot.usage.sms_sent_30d} detail={`${snapshot.usage.sms_failed_30d} failed · ${snapshot.usage.sms_pending} pending`} />
        <Stat label="WhatsApp conversations 30d" value={snapshot.usage.whatsapp_conversations_30d} detail="Conversation records, message cost নয়" />
        <Stat label="Low credits" value={low.length} detail="Balance 25 বা তার কম" href="/admin/merchants?view=low-credits" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b border-white/[0.07] p-5"><h2 className="font-bold text-white">Top merchants by AI usage</h2></div>
          {snapshot.usage.top_merchants.length === 0 ? <div className="p-5"><EmptyState title="Usage data নেই" detail="AI usage হলে top merchant এখানে দেখা যাবে।" /></div> : (
            <div className="overflow-x-auto"><table className={tableClass}><thead><tr><th className={thClass}>Merchant</th><th className={thClass}>AI credits 30d</th><th className={thClass}>SMS records 30d</th></tr></thead>
            <tbody className="divide-y divide-white/[0.06]">{snapshot.usage.top_merchants.map((row) => <tr key={row.merchant_id}><td data-label="Merchant" className={tdClass}><Link href={`/admin/merchants/${row.merchant_id}`} className="font-semibold text-white hover:text-brass-300">{row.merchant_name}</Link></td><td data-label="AI credits 30d" className={`${tdClass} nums`}>{row.ai_credits.toLocaleString()}</td><td data-label="SMS records 30d" className={`${tdClass} nums`}>{row.sms_count}</td></tr>)}</tbody></table></div>
          )}
        </Card>
        <Card className="h-fit p-5">
          <h2 className="font-bold text-white">Low-credit alerts</h2>
          {low.length === 0 ? <p className="mt-3 text-sm text-zinc-500">কোনো low-credit merchant নেই।</p> : (
            <div className="mt-4 space-y-3">{low.slice(0, 12).map((merchant) => <Link key={merchant.id} href={`/admin/merchants/${merchant.id}`} className="flex min-h-12 items-center justify-between gap-4 rounded-xl bg-white/[0.03] px-3 py-2 hover:bg-white/[0.05]"><span className="font-semibold text-zinc-100">{merchant.name}</span><span className="nums text-sm text-amber-300">{merchant.credit_balance} credits</span></Link>)}</div>
          )}
          <p className="mt-4 text-sm leading-6 text-zinc-500">Grant/adjust credit action এখনো যোগ করা হয়নি, কারণ reason/expiry/ledger policy owner approval ছাড়া balance বদলানো নিরাপদ নয়।</p>
        </Card>
      </div>
    </>
  );
}
