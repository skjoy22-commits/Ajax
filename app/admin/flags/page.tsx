import { updateFeatureFlag } from "@/app/admin/actions";
import { Card, EmptyState, Notice, PageHeader, SetupRequired, StatusPill, buttonClass, inputClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { canPerform, formatDateTime, maskEmail } from "@/lib/admin";

export default async function FlagsPage({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Configure" title="Feature Flags" description="Release ও kill-switch control।" /><SetupRequired message={setupError!} /></>;
  const canManage = canPerform(snapshot.actor.role, "flags.manage");
  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader eyebrow="Configure" title="Feature Flags" description="Flag হলো released-now control; entitlement থেকে আলাদা। যেসব flag এখনো server-enforced নয়, সেগুলো স্পষ্টভাবে Not wired লেখা আছে—toggle save হলেও product behaviour বদলাবে না।" />
      {snapshot.feature_flags.length === 0 ? <EmptyState title="কোনো feature flag নেই" detail="Migration seed apply হলে flag এখানে আসবে।" /> : (
        <div className="grid gap-5 lg:grid-cols-2">{snapshot.feature_flags.map((flag) => (
          <Card key={flag.key} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="font-mono font-bold text-white">{flag.key}</h2><p className="mt-1 max-w-xl text-sm leading-6 text-zinc-500">{flag.description}</p></div>
              <StatusPill value={flag.enabled ? "enabled" : "pending"} />
            </div>
            <p className={`mt-4 rounded-xl p-3 text-sm ${flag.enforcement_status === "server_enforced" ? "bg-emerald-400/10 text-emerald-200" : "bg-amber-400/10 text-amber-200"}`}>
              {flag.enforcement_status === "server_enforced" ? "Server-enforced" : "Not wired yet — database value only, product behaviour এখনো বদলায় না।"}
            </p>
            <p className="mt-3 text-xs text-zinc-500">Updated {formatDateTime(flag.updated_at)} · {maskEmail(flag.updated_by)}</p>
            <form action={updateFeatureFlag} className="ax-flag-form mt-5 flex flex-wrap items-end gap-3 border-t border-white/[0.07] pt-5">
              <input type="hidden" name="key" value={flag.key} /><input type="hidden" name="return_to" value="/admin/flags" />
              <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-300"><input type="checkbox" name="enabled" value="1" defaultChecked={flag.enabled} className="h-5 w-5 accent-[#c9a227]" /> Enabled</label>
              <label className="text-xs font-semibold text-zinc-400">Rollout %<input name="rollout" type="number" min="0" max="100" defaultValue={flag.rollout_percent} className={`${inputClass} mt-1 w-28`} /></label>
              <button disabled={!canManage} className={buttonClass}>Save flag</button>
            </form>
          </Card>
        ))}</div>
      )}
    </>
  );
}
