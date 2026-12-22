import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getLocale, getDict, t } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const merchant = await getActiveMerchant(supabase, user.email.toLowerCase());
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

async function addService(formData: FormData) {
  "use server";
  const { supabase, merchant } = await getMerchant();
  const name = String(formData.get("name") || "").trim();
  const mode = String(formData.get("price_mode") || "fixed");
  const pmin = Number(formData.get("price_min") || 0);
  const pmax = formData.get("price_max") ? Number(formData.get("price_max")) : null;
  const dur = Number(formData.get("duration_min") || 60);
  if (!name || pmin <= 0) return;
  await supabase.from("services").insert({
    merchant_id: merchant.id,
    name,
    price_mode: mode,
    price_min: pmin,
    price_max: mode === "range" ? pmax : null,
    duration_min: dur,
  });
  revalidatePath("/merchant/services");
  revalidatePath("/merchant");
}

async function toggleService(formData: FormData) {
  "use server";
  const { supabase, merchant } = await getMerchant();
  const id = String(formData.get("id") || "");
  const active = formData.get("active") === "1";
  await supabase
    .from("services")
    .update({ active })
    .eq("id", id)
    .eq("merchant_id", merchant.id);
  revalidatePath("/merchant/services");
}

export default async function ServicesPage() {
  const { supabase, merchant } = await getMerchant();
  const { data: services } = await supabase
    .from("services")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: true });

  const locale = await getLocale();
  const dict = getDict(locale);
  const vl = getVerticalLabels(merchant.business_type, locale);

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Header bar with Dakio tabs & template quick action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brass-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-brass-500" />
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Catalogue Management</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white mt-0.5">{vl.servicePlural}</h1>
          <p className="text-xs text-zinc-400">
            {vl.isBn
              ? `${vl.servicePlural} মেনু, দাম ও ${vl.booking} সময় এক জায়গায় সামলান।`
              : `Manage your ${vl.servicePlural.toLowerCase()} menu, pricing modes, and ${vl.booking.toLowerCase()} durations.`}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href="/merchant/services"
            className="rounded-xl bg-white/[0.08] border border-white/[0.1] px-3.5 py-2 text-xs font-semibold text-white shadow-xs"
          >
            {vl.servicePlural} ({services?.length ?? 0})
          </Link>
          <Link
            href="/merchant/services/setup"
            className="inline-flex items-center gap-1.5 rounded-xl metallic-brass-btn px-3.5 py-2 text-xs font-bold text-ink-950 transition-all shadow-xs"
          >
            <span>⚡ {t(dict, "services.setupApply")}</span>
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: Add Service Card (2 cols) */}
        <section className="lg:col-span-2 rounded-2xl obsidian-card p-6 h-fit">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] mb-4">
            <h2 className="text-base font-bold text-white tracking-tight">
              {vl.isBn ? `${vl.service} যোগ করুন` : `Add a ${vl.service}`}
            </h2>
            <span className="text-[10px] font-bold text-brass-400 uppercase tracking-widest bg-brass-500/15 border border-brass-500/25 px-2 py-0.5 rounded">New</span>
          </div>
          <form action={addService} className="space-y-4">
            <div>
              <label htmlFor="name" className="text-xs font-semibold text-zinc-300 block">
                {t(dict, "svc.nameLabel")}
              </label>
              <input
                id="name"
                name="name"
                required
                placeholder={t(dict, "svc.namePh")}
                className="min-h-10 mt-1.5 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brass-500"
              />
            </div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor="price_mode" className="text-xs font-semibold text-zinc-300 block">
                  {t(dict, "svc.priceMode")}
                </label>
                <select
                  id="price_mode"
                  name="price_mode"
                  className="min-h-10 mt-1.5 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-2.5 py-2 text-xs font-medium text-white focus:outline-none focus:border-brass-500 cursor-pointer"
                >
                  <option className="bg-[#111815]" value="fixed">{t(dict, "svc.modeFixed")}</option>
                  <option className="bg-[#111815]" value="starts">{t(dict, "svc.modeStarts")}</option>
                  <option className="bg-[#111815]" value="range">{t(dict, "svc.modeRange")}</option>
                  <option className="bg-[#111815]" value="quote">{t(dict, "svc.modeQuote")}</option>
                </select>
              </div>
              <div>
                <label htmlFor="duration_min" className="text-xs font-semibold text-zinc-300 block">
                  {t(dict, "svc.durationLabel")}
                </label>
                <input
                  id="duration_min"
                  name="duration_min"
                  type="number"
                  min="15"
                  step="15"
                  defaultValue="60"
                  className="min-h-10 nums font-mono mt-1.5 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2 text-sm text-white focus:outline-none focus:border-brass-500"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor="price_min" className="text-xs font-semibold text-zinc-300 block">
                  {t(dict, "svc.priceLabel")}
                </label>
                <input
                  id="price_min"
                  name="price_min"
                  type="number"
                  min="0"
                  placeholder="0"
                  className="min-h-10 nums font-mono mt-1.5 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2 text-sm text-white focus:outline-none focus:border-brass-500"
                />
              </div>
              <div>
                <label htmlFor="price_max" className="text-xs font-semibold text-zinc-300 block">
                  {t(dict, "svc.priceMaxLabel")}
                </label>
                <input
                  id="price_max"
                  name="price_max"
                  type="number"
                  min="0"
                  placeholder="Optional"
                  className="min-h-10 nums font-mono mt-1.5 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2 text-sm text-white focus:outline-none focus:border-brass-500"
                />
              </div>
            </div>
            <button className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn font-bold text-ink-950 transition shadow-sm mt-2">
              {t(dict, "svc.add")}
            </button>
          </form>
        </section>

        {/* Right: Existing Services List (3 cols) */}
        <section className="lg:col-span-3 rounded-2xl obsidian-card p-6">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] mb-4">
            <h2 className="text-base font-bold text-white tracking-tight">
              {vl.isBn ? `আপনার ${vl.servicePlural}` : `Your ${vl.servicePlural}`}
            </h2>
            <span className="text-xs text-zinc-400 font-medium">
              {services?.length ?? 0} active in catalogue
            </span>
          </div>

          {services && services.length > 0 ? (
            <div className="space-y-3">
              {services.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-4 rounded-xl border border-white/[0.08] bg-[#141E19]/80 hover:border-brass-500/40 hover:bg-[#18241F] transition-all"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white text-sm truncate">
                        {locale === "bn" ? s.name_bn || s.name : s.name_en || s.name}
                      </span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        s.active ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25" : "bg-white/[0.05] text-zinc-400 border border-white/[0.08]"
                      }`}>
                        {s.active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-zinc-400">
                      <span className="font-mono font-bold text-brass-400">৳{Number(s.price_min)}</span>
                      <span>·</span>
                      <span className="font-mono">{s.duration_min} min</span>
                      <span>·</span>
                      <span className="capitalize">{s.price_mode}</span>
                    </div>
                  </div>
                  <form action={toggleService} className="shrink-0">
                    <input type="hidden" name="id" value={s.id} />
                    <input
                      type="hidden"
                      name="active"
                      value={s.active ? "0" : "1"}
                    />
                    <button className={`min-h-9 cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-all ${
                      s.active
                        ? "border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                        : "border-brass-500/40 bg-brass-500/15 text-brass-300 hover:bg-brass-500/25"
                    }`}>
                      {s.active ? t(dict, "svc.deactivate") : t(dict, "svc.activate")}
                    </button>
                  </form>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center text-zinc-500">
              <p className="text-sm">{t(dict, "svc.empty")}</p>
              <Link
                href="/merchant/services/setup"
                className="mt-3 inline-block text-xs font-bold text-brass-400 hover:underline"
              >
                Apply a 1-click business template →
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}