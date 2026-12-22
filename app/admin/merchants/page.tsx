import Link from "next/link";
import { Card, EmptyState, PageHeader, SetupRequired, StatusPill, inputClass, secondaryButtonClass, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { activationStage, formatDateTime, maskEmail, merchantRiskFlags } from "@/lib/admin";
import { getIndustryLabel } from "@/lib/vertical";

const views = ["all", "paid", "free", "expiring", "inactive", "stuck", "low-credits", "suspended"] as const;
export default async function MerchantsPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Operate" title="Merchants" description="সব merchant/business এক জায়গায়।" /><SetupRequired message={setupError!} /></>;
  const view = views.includes(sp.view as typeof views[number]) ? sp.view! : "all";
  const q = (sp.q || "").trim().toLowerCase();
  const merchants = snapshot.merchants.filter((merchant) => {
    const flags = merchantRiskFlags(merchant);
    const inView = view === "all" ? true
      : view === "paid" ? merchant.plan_id !== "free"
      : view === "free" ? merchant.plan_id === "free"
      : view === "expiring" ? flags.some((flag) => flag.includes("expires"))
      : view === "inactive" ? merchant.bookings_30d === 0
      : view === "stuck" ? flags.some((flag) => flag.includes("Stuck"))
      : view === "low-credits" ? merchant.credit_balance <= 25
      : merchant.admin_status === "suspended";
    return inView && (!q || `${merchant.name} ${merchant.slug} ${merchant.business_type} ${getIndustryLabel(merchant.business_type, "bn")} ${getIndustryLabel(merchant.business_type, "en")} ${merchant.owner_email} ${merchant.tags.join(" ")}`.toLowerCase().includes(q));
  });
  const viewCount = (item: string) => item === "all" ? snapshot.merchants.length
    : snapshot.merchants.filter((merchant) => {
      const flags = merchantRiskFlags(merchant);
      return item === "paid" ? merchant.plan_id !== "free"
        : item === "free" ? merchant.plan_id === "free"
        : item === "expiring" ? flags.some((f) => f.includes("expires"))
        : item === "inactive" ? merchant.bookings_30d === 0
        : item === "stuck" ? flags.some((f) => f.includes("Stuck"))
        : item === "low-credits" ? merchant.credit_balance <= 25
        : merchant.admin_status === "suspended";
    }).length;
  return (
    <>
      <PageHeader eyebrow="Operate" title="Merchants" description="Owner email masked থাকে। Merchant 360-তে activation, subscription, usage, support, notes ও explainable risk signal দেখুন।" />
      <div className="ax-tabs">{views.map((item) => <Link key={item} href={`/admin/merchants?view=${item}`} className={`ax-tab${view === item ? " is-active" : ""}`}>{item.replace("-", " ")}<span className="ax-tab-count">{viewCount(item)}</span></Link>)}</div>
      <form className="ax-toolbar" style={{ maxWidth: 560 }} action="/admin/merchants"><input type="hidden" name="view" value={view} /><input name="q" defaultValue={sp.q || ""} placeholder="Business, slug, type বা tag খুঁজুন" className={inputClass} aria-label="Search merchants" /><button className={secondaryButtonClass}>Search</button></form>
      <Card className="overflow-hidden">
        {merchants.length === 0 ? <div className="p-5"><EmptyState title="কোনো merchant পাওয়া যায়নি" detail="Search/filter বদলে আবার দেখুন।" /></div> : (
          <div className="overflow-x-auto"><table className={tableClass}>
            <thead><tr><th className={thClass}>Business</th><th className={thClass}>Plan</th><th className={thClass}>Activation</th><th className={thClass}>Bookings 30d</th><th className={thClass}>Credits</th><th className={thClass}>Risk</th><th className={thClass}>Joined</th></tr></thead>
            <tbody className="divide-y divide-white/[0.06]">{merchants.map((merchant) => {
              const flags = merchantRiskFlags(merchant);
              return <tr key={merchant.id} className="hover:bg-white/[0.02]">
                <td data-label="Business" className={tdClass}><Link href={`/admin/merchants/${merchant.id}`} className="font-semibold text-white hover:text-brass-300">{merchant.name}</Link><span className="block text-xs text-zinc-500">{getIndustryLabel(merchant.business_type, "bn")} · /{merchant.slug} · {maskEmail(merchant.owner_email)}</span>{merchant.tags.length ? <span className="mt-1 block text-xs text-brass-300">{merchant.tags.join(", ")}</span> : null}</td>
                <td data-label="Plan" className={tdClass}><StatusPill value={merchant.plan_id} />{merchant.admin_status === "suspended" ? <span className="ml-2"><StatusPill value="suspended" /></span> : null}</td>
                <td data-label="Activation" className={tdClass}>{activationStage(merchant).label}</td>
                <td data-label="Bookings 30d" className={`${tdClass} nums`}>{merchant.bookings_30d}</td>
                <td data-label="Credits" className={`${tdClass} nums`}>{merchant.credit_balance.toLocaleString()} / {merchant.monthly_credit_cap.toLocaleString()}</td>
                <td data-label="Risk" className={`${tdClass} max-w-64 whitespace-normal text-xs leading-5`}>{flags.slice(0, 2).join(" · ") || "—"}</td>
                <td data-label="Joined" className={tdClass}>{formatDateTime(merchant.created_at)}</td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
