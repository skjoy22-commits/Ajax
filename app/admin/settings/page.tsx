import Link from "next/link";
import { Card, PageHeader, SetupRequired, StatusPill } from "@/components/admin/ui";
import { getAdminSnapshot, paymentReadiness } from "@/lib/admin-data";

export default async function SettingsPage() {
  const { snapshot, setupError, paymentsEnabled } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Protect" title="Settings" description="Payment ও platform readiness।" /><SetupRequired message={setupError!} /></>;
  if (!["owner", "ops"].includes(snapshot.actor.role)) return <><PageHeader eyebrow="Protect" title="Settings" description="এই operational configuration শুধু Owner/Ops দেখতে পারবেন।" /></>;
  const readiness = paymentReadiness(paymentsEnabled, snapshot);
  const rows = [
    ["App payment gate (AJAX_PAYMENTS_ENABLED)", readiness.appPaymentsEnabled, "শুধু exact true হলে ON; এখন OFF রাখাই approved অবস্থা"],
    ["Database payment gate", readiness.dbPaymentsEnabled, "Migration 0022/0023 payment চালু করে না"],
    ["Manual payment number", readiness.manualNumberConfigured, "Configured কিনা শুধু signal; number দেখানো হয় না"],
    ["bKash checkout credentials", readiness.bkashCheckoutConfigured, "Secret value কখনো UI-তে আসে না"],
    ["Secret encryption key", readiness.encryptionKeyConfigured, "AI/Google secret encryption-এর জন্য দরকার"],
    ["Cron secret env", readiness.cronSecretConfigured, "Edge Function secret আলাদাভাবে যাচাই করতে হবে"],
  ] as const;
  return (
    <>
      <PageHeader eyebrow="Protect" title="Settings" description="Payment launch-এর আগে readiness checklist। এই page থেকে payment চালু করার switch দেওয়া হয়নি, যাতে ভুল করে live payment চালু না হয়।" />
      <Card className="overflow-hidden"><div className="divide-y divide-white/[0.06]">
        {rows.map(([label, value, detail]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div><p className="font-bold text-white">{label}</p><p className="mt-1 text-sm text-zinc-500">{detail}</p></div>
            <StatusPill value={value ? "enabled" : "pending"} />
          </div>
        ))}
      </div></Card>
      <div className="mt-6 grid gap-5 md:grid-cols-3">
        {[["Plans & entitlements", "/admin/plans", "Price/limit owner-only audited edit"], ["Feature flags", "/admin/flags", "Not-wired flag স্পষ্টভাবে labelled"], ["Admin team & security", "/admin/team", "RBAC, lockout protection, checklist"]].map(([label, href, detail]) => (
          <Link key={href} href={href} className="rounded-2xl border border-white/[0.08] bg-[#101413] p-5 transition hover:border-brass-500/35">
            <span className="font-bold text-white">{label}</span><span className="mt-1 block text-sm leading-6 text-zinc-500">{detail}</span>
          </Link>
        ))}
      </div>
      <Card className="mt-6 p-5">
        <h2 className="font-bold text-white">Payment চালু করার আগে owner সিদ্ধান্ত</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-zinc-400">
          <li>Real bKash/Nagad merchant number ও verification process</li>
          <li>Grace, refund, proration ও renewal policy</li>
          <li>Manual TrxID নাকি bKash checkout, নাকি দুটোই</li>
          <li>Support SLA, alert routing ও second admin/self-approval test process</li>
          <li>App env ও database gate দুটোই আলাদা approval নিয়ে ON করা</li>
        </ul>
      </Card>
    </>
  );
}
