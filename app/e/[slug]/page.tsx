import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import { getLocale, getDict, t } from "@/lib/i18n";
import { getPublicIndustryLabel, getVerticalLabels } from "@/lib/vertical";
import { AnalyticsScripts } from "@/components/analytics-scripts";
import LanguageSwitcher from "@/components/language-switcher";

async function submitEnquiry(formData: FormData) {
  "use server";
  const slug = String(formData.get("slug") || "");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_enquiry", {
    p_slug: slug,
    p_name: String(formData.get("name") || ""),
    p_phone: String(formData.get("phone") || ""),
    p_service: (formData.get("service") as string) || null,
    p_body: String(formData.get("body") || ""),
  });
  if (error || data?.error)
    redirect(`/e/${slug}?err=${encodeURIComponent(data?.error ?? "failed")}`);
  redirect(`/e/${slug}?sent=1`);
}

export const instant = false;

export default async function EnquiryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ err?: string; sent?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = getDict(locale);
  const supabase = await createClient();
  const { data: storefront } = await supabase.rpc("get_public_storefront", { p_slug: slug });
  const merchant = storefront?.merchant;
  if (!merchant) notFound();

  // Industry-aware vocabulary for this merchant
  const businessType = merchant.business_type || "general_service";
  const vl = getVerticalLabels(businessType, locale);
  const industryLabel = getPublicIndustryLabel(businessType, locale);

  const services = storefront.services ?? [];
  const addons = storefront.addons ?? {};

  const brandInitial = merchant.name ? merchant.name.trim().charAt(0).toUpperCase() : "A";
  const svcName = (row: { name: string; name_en?: string | null; name_bn?: string | null }) =>
    locale === "bn" ? row.name_bn || row.name : row.name_en || row.name;

  return (
    <div className="min-h-dvh bg-[#080C0B] text-zinc-100 flex flex-col selection:bg-brass-500/30 selection:text-brass-300">
      <AnalyticsScripts
        metaPixelId={addons?.meta_pixel_id}
        gtmId={addons?.gtm_id}
      />

      {/* Top Header */}
      <header className="border-b border-white/[0.08] bg-[#0E1412]/80 backdrop-blur-md sticky top-0 z-30 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brass-400 to-brass-600 text-sm font-black text-ink-950 shadow-md shadow-brass-500/20">
              {brandInitial}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-base leading-tight tracking-tight">
                  {merchant.name}
                </span>
                <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {t(dict, "b.verified")}
                </span>
              </div>
              <span className="text-[11px] text-zinc-400 block mt-0.5">
                {industryLabel ? `${industryLabel} · ` : ""}{vl.customer} {t(dict, "enq.suffix").toLowerCase()} · {t(dict, "enq.directResponse")}
              </span>
            </div>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-8 space-y-6">
        {sp.sent ? (
          <div role="alert" className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 backdrop-blur-md shadow-2xl text-center space-y-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 text-2xl font-bold">
              ✓
            </span>
            <h2 className="font-bold text-emerald-400 text-lg">
              {t(dict, "enq.sentTitle")}
            </h2>
            <p className="text-sm text-zinc-300 max-w-md mx-auto leading-relaxed">
              {t(dict, "enq.sentBody")}
            </p>
            <div className="pt-2">
              <a
                href={`/e/${slug}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-semibold transition"
              >
                ← {t(dict, "enq.another").replace("← ", "")}
              </a>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-6 sm:p-7 backdrop-blur-xl shadow-2xl space-y-5">
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">
                {merchant.name} — {vl.customer} {t(dict, "enq.suffix").toLowerCase()}
              </h1>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                {t(dict, "enq.intro").replace("enquiry", vl.customer.toLowerCase() + " enquiry")}
              </p>
            </div>

            <form action={submitEnquiry} className="space-y-4">
              <input type="hidden" name="slug" value={slug} />

              <div>
                <label htmlFor="name" className="text-xs font-semibold text-zinc-300 uppercase tracking-wider block mb-1.5">
                  {t(dict, "enq.nameLabel")}
                </label>
                <input
                  id="name"
                  name="name"
                  required
                  placeholder={t(dict, "enq.namePh")}
                  className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-brass-500 focus:outline-none focus:ring-1 focus:ring-brass-500/50 transition-all"
                />
              </div>

              <div>
                <label htmlFor="phone" className="text-xs font-semibold text-zinc-300 uppercase tracking-wider block mb-1.5">
                  {t(dict, "enq.phoneLabel")}
                </label>
                <input
                  id="phone"
                  name="phone"
                  inputMode="tel"
                  required
                  placeholder={t(dict, "enq.phonePh")}
                  className="min-h-11 nums w-full rounded-xl border border-white/[0.12] bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-brass-500 focus:outline-none focus:ring-1 focus:ring-brass-500/50 transition-all"
                />
              </div>

              <div>
                <label htmlFor="service" className="text-xs font-semibold text-zinc-300 uppercase tracking-wider block mb-1.5">
                  {vl.service} ({t(dict, "enq.optional").toLowerCase()})
                </label>
                <select
                  id="service"
                  name="service"
                  className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#0E1412] px-3.5 py-2.5 text-sm text-white focus:border-brass-500 focus:outline-none focus:ring-1 focus:ring-brass-500/50 transition-all cursor-pointer"
                >
                  <option value="" className="bg-[#0E1412] text-zinc-400">
                    {t(dict, "enq.selectPh")}
                  </option>
                  {(services ?? []).map((s: { id: string; name: string; name_en?: string | null; name_bn?: string | null }) => (
                    <option key={s.id} value={s.id} className="bg-[#0E1412] text-white">
                      {svcName(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="body" className="text-xs font-semibold text-zinc-300 uppercase tracking-wider block mb-1.5">
                  {t(dict, "enq.messageLabel")}
                </label>
                <textarea
                  id="body"
                  name="body"
                  required
                  rows={4}
                  placeholder={t(dict, "enq.bodyPh")}
                  className="w-full rounded-xl border border-white/[0.12] bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-brass-500 focus:outline-none focus:ring-1 focus:ring-brass-500/50 transition-all"
                />
              </div>

              {sp.err ? (
                <p className="text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
                  {t(dict, "enq.err")}
                </p>
              ) : null}

              <div className="pt-2">
                <button
                  type="submit"
                  className="metallic-brass-btn w-full py-3.5 rounded-xl text-ink-950 font-black text-sm tracking-wide shadow-lg shadow-brass-500/25 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{t(dict, "enq.send")}</span>
                  <span>→</span>
                </button>
              </div>
            </form>
          </div>
        )}

        <footer className="text-center py-6 text-xs text-zinc-400 space-y-1">
          <p>{t(dict, "b.poweredBy")}</p>
        </footer>
      </main>
    </div>
  );
}
