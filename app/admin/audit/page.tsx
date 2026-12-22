import Link from "next/link";
import { Card, EmptyState, PageHeader, SetupRequired, inputClass, secondaryButtonClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { formatDateTime, maskEmail } from "@/lib/admin";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; entry?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Protect" title="Audit Log" description="Append-only admin/system actions।" /><SetupRequired message={setupError!} /></>;
  const q = (sp.q || "").trim().toLowerCase();
  const rows = snapshot.audit.filter((entry) => !q || `${entry.action} ${entry.actor} ${entry.merchant_name || ""}`.toLowerCase().includes(q));
  const selected = snapshot.audit.find((entry) => entry.id === sp.entry) || rows[0] || null;
  return (
    <>
      <PageHeader eyebrow="Protect" title="Audit Log" description="Admin action, actor, target ও before/after metadata। Audit entry edit/delete করার UI নেই।" />
      <form className="ax-toolbar" style={{ maxWidth: 560 }} action="/admin/audit"><input name="q" defaultValue={sp.q || ""} placeholder="Action, actor বা merchant খুঁজুন" className={inputClass} aria-label="Search audit log" /><button className={secondaryButtonClass}>Search</button></form>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          {rows.length === 0 ? <div className="p-5"><EmptyState title="Audit entry পাওয়া যায়নি" detail="Search বদলে দেখুন।" /></div> : (
            <div className="divide-y divide-white/[0.06]">{rows.map((entry) => (
              <Link key={entry.id} href={`/admin/audit?entry=${entry.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`block p-4 hover:bg-white/[0.03] ${selected?.id === entry.id ? "bg-brass-500/[0.06]" : ""}`}>
                <span className="font-semibold capitalize text-zinc-100">{entry.action.replaceAll("_", " ")}</span>
                <span className="mt-1 block text-xs text-zinc-500">{maskEmail(entry.actor)} · {entry.merchant_name || "Platform"} · {formatDateTime(entry.created_at)}</span>
              </Link>
            ))}</div>
          )}
        </Card>
        <Card className="h-fit p-5 xl:sticky xl:top-32">
          <h2 className="font-bold text-white">Entry detail</h2>
          {selected ? (
            <>
              <dl className="mt-4 space-y-3 text-sm">
                {[["Action", selected.action], ["Actor", maskEmail(selected.actor)], ["Merchant", selected.merchant_name || "Platform"], ["Time", formatDateTime(selected.created_at)]].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4"><dt className="text-zinc-500">{label}</dt><dd className="text-right font-semibold text-zinc-100">{value}</dd></div>
                ))}
              </dl>
              <h3 className="mt-5 text-sm font-bold text-zinc-200">Before / after metadata</h3>
              <pre className="mt-2 max-h-96 overflow-auto rounded-xl bg-black/40 p-4 text-xs leading-5 text-zinc-300">{JSON.stringify(selected.meta || {}, null, 2).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[masked-email]")}</pre>
            </>
          ) : <p className="mt-3 text-sm text-zinc-500">Entry নির্বাচন করুন।</p>}
        </Card>
      </div>
    </>
  );
}
