import { updatePlan } from "@/app/admin/actions";
import { Card, Notice, PageHeader, SetupRequired, StatusPill, buttonClass, inputClass, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { canPerform, formatBdt } from "@/lib/admin";

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Configure" title="Plans & Entitlements" description="Plan price ও entitlement matrix।" /><SetupRequired message={setupError!} /></>;
  const canEdit = snapshot.actor.role === "owner" && canPerform(snapshot.actor.role, "plans.manage");
  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader eyebrow="Configure" title="Plans & Entitlements" description="Entitlement হলো billing truth: কোন plan কী পাবে। Feature flag থেকে আলাদা। Price/limit বদলালে typed confirmation ও audit log আবশ্যক; existing subscriber grandfathering policy এখনো owner decision বাকি।" />
      <div className="grid gap-5 xl:grid-cols-3">{snapshot.plans.map((plan) => (
        <Card key={plan.id} className="p-5">
          <div className="flex items-start justify-between gap-4"><div><h2 className="text-xl font-bold capitalize text-white">{plan.id}</h2><p className="nums mt-1 text-2xl font-bold text-brass-300">{formatBdt(plan.price_bdt)}<span className="text-sm font-medium text-zinc-500">/month</span></p></div><StatusPill value={plan.active ? "active" : "pending"} /></div>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            {[["AI credits", plan.credits.toLocaleString()], ["SMS", plan.sms.toLocaleString()], ["Channels", String(plan.max_channels)], ["Subscribers", String(plan.subscriber_count)], ["Pending", String(plan.pending_count)]].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-white/[0.03] p-3"><dt className="text-xs text-zinc-500">{label}</dt><dd className="nums mt-1 font-bold text-white">{value}</dd></div>
            ))}
          </dl>
          <form action={updatePlan} className="mt-5 space-y-3 border-t border-white/[0.07] pt-5">
            <input type="hidden" name="plan_id" value={plan.id} /><input type="hidden" name="return_to" value="/admin/plans" />
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-zinc-400">Price BDT<input name="price_bdt" type="number" min="0" step="1" defaultValue={Number(plan.price_bdt)} className={`${inputClass} mt-1`} /></label>
              <label className="text-xs font-semibold text-zinc-400">Credits<input name="credits" type="number" min="0" step="1" defaultValue={plan.credits} className={`${inputClass} mt-1`} /></label>
              <label className="text-xs font-semibold text-zinc-400">SMS<input name="sms" type="number" min="0" step="1" defaultValue={plan.sms} className={`${inputClass} mt-1`} /></label>
              <label className="text-xs font-semibold text-zinc-400">Channels<input name="max_channels" type="number" min="1" step="1" defaultValue={plan.max_channels} className={`${inputClass} mt-1`} /></label>
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-300"><input type="checkbox" name="active" value="1" defaultChecked={plan.active} className="h-5 w-5 accent-[#c9a227]" /> Plan active</label>
            <input name="confirm" placeholder="Confirm করতে UPDATE PLAN লিখুন" className={inputClass} aria-label="Plan update confirmation" />
            <button disabled={!canEdit} className={`${buttonClass} w-full`}>Save plan with audit</button>
            {!canEdit ? <p className="text-xs text-zinc-500">শুধু Owner plan edit করতে পারবেন।</p> : null}
          </form>
        </Card>
      ))}</div>
      <Card className="mt-6 overflow-hidden">
        <div className="border-b border-white/[0.07] p-5"><h2 className="font-bold text-white">Entitlements matrix</h2></div>
        <div className="overflow-x-auto"><table className={tableClass}><thead><tr><th className={thClass}>Entitlement</th>{snapshot.plans.map((plan) => <th key={plan.id} className={`${thClass} capitalize`}>{plan.id}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/[0.06]">
          {[["Price", snapshot.plans.map((plan) => formatBdt(plan.price_bdt))], ["AI credits", snapshot.plans.map((plan) => plan.credits.toLocaleString())], ["SMS", snapshot.plans.map((plan) => plan.sms.toLocaleString())], ["Channels", snapshot.plans.map((plan) => String(plan.max_channels))]].map(([label, values]) => (
            <tr key={String(label)}><td data-label="Entitlement" className={`${tdClass} font-semibold text-white`}>{label}</td>{(values as string[]).map((value, index) => <td key={index} className={`${tdClass} nums`}>{value}</td>)}</tr>
          ))}
        </tbody></table></div>
      </Card>
    </>
  );
}
