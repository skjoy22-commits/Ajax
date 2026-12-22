import { Card, PageHeader, SetupRequired, Stat, StatusPill } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/admin";

export default async function HealthPage() {
  const { snapshot, setupError, paymentsEnabled } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Protect" title="System Health" description="Honest operational signals।" /><SetupRequired message={setupError!} /></>;
  if (!["owner", "ops"].includes(snapshot.actor.role)) return <><PageHeader eyebrow="Protect" title="System Health" description="এই operational configuration শুধু Owner/Ops দেখতে পারবেন।" /></>;
  const rows = [
    ["Admin snapshot RPC", true, `Generated ${formatDateTime(snapshot.generated_at)}`],
    ["Database payment gate", snapshot.payments_enabled_db, snapshot.payments_enabled_db ? "ON" : "OFF — expected while payment launch pending"],
    ["App payment gate", paymentsEnabled, paymentsEnabled ? "ON" : "OFF — expected while payment launch pending"],
    ["SMS queue", Number(snapshot.health.sms_failed || 0) === 0, `${snapshot.health.sms_pending || 0} pending · ${snapshot.health.sms_failed || 0} failed`],
    ["Suspended merchants", Number(snapshot.health.suspended_merchants || 0) === 0, `${snapshot.health.suspended_merchants || 0} suspended`],
    ["Mitra paused", Number(snapshot.health.mitra_paused_merchants || 0) === 0, `${snapshot.health.mitra_paused_merchants || 0} merchant paused`],
  ] as const;
  return (
    <>
      <PageHeader eyebrow="Protect" title="System Health" description="যা safely query করা যায় শুধু সেটাই দেখানো হয়। Vercel/Supabase/Edge Function live status এই page থেকে fake healthy বলা হয় না।" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Latest booking" value={formatDateTime(String(snapshot.health.latest_booking_at || ""))} detail="Database signal" />
        <Stat label="Latest audit" value={formatDateTime(String(snapshot.health.latest_audit_at || ""))} detail="Admin/system audit signal" />
        <Stat label="Latest SMS sent" value={formatDateTime(String(snapshot.health.latest_sms_sent_at || ""))} detail="Queue delivery signal" />
      </div>
      <Card className="mt-6 overflow-hidden"><div className="divide-y divide-white/[0.06]">
        {rows.map(([label, ok, detail]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div><p className="font-bold text-white">{label}</p><p className="mt-1 text-sm text-zinc-500">{detail}</p></div>
            <StatusPill value={ok ? "pass" : "unknown"} />
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div><p className="font-bold text-white">Vercel / Supabase / Edge Functions</p><p className="mt-1 text-sm text-zinc-500">Live provider status Admin RPC থেকে পাওয়া যায় না; deployment dashboard/log থেকে যাচাই করতে হবে।</p></div>
          <StatusPill value="unknown" />
        </div>
      </div></Card>
    </>
  );
}
