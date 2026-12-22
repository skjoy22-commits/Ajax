import Link from "next/link";
import { Card, EmptyState, PageHeader, SetupRequired, Stat, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { activationStage, formatDateTime } from "@/lib/admin";

export default async function ActivationPage() {
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Grow" title="Activation" description="Signup থেকে first value পর্যন্ত funnel।" /><SetupRequired message={setupError!} /></>;
  const stages = ["Signed up", "Setup started", "Booking link ready", "First enquiry", "First booking", "Paid"];
  const counts = stages.map((_, step) => snapshot.merchants.filter((merchant) => activationStage(merchant).step >= step).length);
  const stuck = snapshot.merchants.filter((merchant) => activationStage(merchant).step < 2);
  return (
    <>
      <PageHeader eyebrow="Grow" title="Activation" description="Activated মানে শুধু login নয়; service + hours দিয়ে booking link ready হওয়া এবং তারপর first enquiry/booking পাওয়া।" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stages.map((stage, index) => <Stat key={stage} label={stage} value={counts[index]} detail={snapshot.merchants.length ? `${Math.round((counts[index] / snapshot.merchants.length) * 100)}% of merchants reached this step` : "No merchants yet"} />)}
      </div>
      <Card className="mt-6 overflow-hidden">
        <div className="border-b border-white/[0.07] p-5"><h2 className="font-bold text-white">Stuck activation</h2><p className="mt-1 text-sm text-zinc-500">Booking link ready হওয়ার আগেই আটকে থাকা merchant।</p></div>
        {stuck.length === 0 ? <div className="p-5"><EmptyState title="কেউ setup-এ আটকে নেই" detail="সব merchant অন্তত booking-link-ready stage-এ পৌঁছেছে।" /></div> : (
          <div className="overflow-x-auto"><table className={tableClass}><thead><tr><th className={thClass}>Merchant</th><th className={thClass}>Stage</th><th className={thClass}>Missing</th><th className={thClass}>Joined</th></tr></thead>
          <tbody className="divide-y divide-white/[0.06]">{stuck.map((merchant) => <tr key={merchant.id}><td data-label="Merchant" className={tdClass}><Link href={`/admin/merchants/${merchant.id}`} className="font-semibold text-white hover:text-brass-300">{merchant.name}</Link></td><td data-label="Stage" className={tdClass}>{activationStage(merchant).label}</td><td data-label="Missing" className={tdClass}>{[merchant.services_count === 0 ? "service" : null, merchant.hours_count === 0 ? "hours" : null].filter(Boolean).join(" + ")}</td><td data-label="Joined" className={tdClass}>{formatDateTime(merchant.created_at)}</td></tr>)}</tbody></table></div>
        )}
      </Card>
    </>
  );
}
