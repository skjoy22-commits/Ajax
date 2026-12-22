import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { normalizeBusinessType } from "@/lib/vertical";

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

async function applyTemplate(formData: FormData) {
  "use server";
  const templateId = String(formData.get("template_id") || "");
  const locale = String(formData.get("locale") || "en") as "en" | "bn";
  const { supabase, merchant } = await getMerchant();

  const tmpl = BUSINESS_TEMPLATES.find((t) => t.id === templateId);
  if (!tmpl) return;

  const inserts = tmpl.services.map((s) => ({
    merchant_id: merchant.id,
    name: s.name[locale] || s.name.en,
    name_en: s.name.en,
    name_bn: s.name.bn,
    price_mode: s.price_mode,
    price_min: s.price_min,
    price_max: s.price_mode === "range" ? s.price_max ?? null : null,
    duration_min: s.duration_min,
    active: true,
  }));

  if (inserts.length > 0) {
    await supabase.from("services").insert(inserts);
  }

  if (tmpl.rules) {
    await supabase
      .from("merchants")
      .update({
        advance_percent: tmpl.rules.advance_percent,
        cancel_policy: tmpl.rules.cancel_policy,
      })
      .eq("id", merchant.id);
  }

  revalidatePath("/merchant/services");
  redirect("/merchant/services");
}

export default async function ServicesSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ selected?: string }>;
}) {
  const sp = await searchParams;
  const { merchant } = await getMerchant();
  // Default to the merchant's own industry — Mitra connects them at signup
  const ownIndustry = normalizeBusinessType(merchant.industry_value || merchant.business_type);
  const selectedId = sp.selected || ownIndustry || BUSINESS_TEMPLATES[0].id;
  const selectedTemplate =
    BUSINESS_TEMPLATES.find((t) => t.id === selectedId) || BUSINESS_TEMPLATES[0];
  const isOwnIndustry = !sp.selected && selectedTemplate.id === ownIndustry;

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);

  return (
    <div className="space-y-6">
      {/* Subnav matching Dakio Screenshots 53-55 */}
      <div className="flex items-center gap-2 border-b border-line-200 pb-3">
        <Link
          href="/merchant/services"
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
        >
          {t(dict, "services.navServices")}
        </Link>
        <Link
          href="/merchant/services/setup"
          className="rounded-lg bg-ink-900 px-3 py-1.5 text-xs font-semibold text-paper-50"
        >
          {t(dict, "services.navSetup")}
        </Link>
      </div>

      <div>
        <h1 className="text-xl font-semibold text-ink-900">
          {t(dict, "services.setupTitle")}
        </h1>
        <p className="text-sm text-ink-800">
          {t(dict, "services.setupDesc")}
        </p>
      </div>

      {/* Industry auto-connection badge — Mitra connected this vertical at signup */}
      {isOwnIndustry && (
        <div className="inline-flex items-center gap-2 self-start rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-600">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-black text-white">
            ✓
          </span>
          <span>
            {locale === "bn"
              ? `মিত্র আপনার ইন্ডাস্ট্রির সাথে সংযুক্ত: ${selectedTemplate.name[locale] || selectedTemplate.name.en}`
              : `Mitra is connected to your industry: ${selectedTemplate.name[locale] || selectedTemplate.name.en}`}
          </span>
        </div>
      )}

      {/* Template cards grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
        {BUSINESS_TEMPLATES.map((tmpl) => {
          const isSelected = tmpl.id === selectedTemplate.id;
          return (
            <Link
              key={tmpl.id}
              href={`/merchant/services/setup?selected=${tmpl.id}`}
              className={`rounded-2xl border p-4 transition-all ${
                isSelected
                  ? "border-brass-500 bg-brass-100/30 ring-2 ring-brass-500"
                  : "border-line-200 bg-white hover:border-line-200/80 hover:bg-paper-50"
              }`}
            >
              <h3 className="font-semibold text-ink-900">
                {tmpl.name[locale] || tmpl.name.en}
              </h3>
              <p className="mt-1 line-clamp-2 text-xs text-ink-800">
                {tmpl.desc[locale] || tmpl.desc.en}
              </p>
              <span className="nums mt-3 inline-block rounded-md bg-paper-100 px-2 py-0.5 text-[11px] font-medium text-ink-700">
                {tmpl.services.length} {t(dict, "nav.services")}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Selected Template Review & Apply Section (Dakio Screenshot 55, 59, 60) */}
      <div className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-line-200 pb-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brass-700">
              {t(dict, "services.previewTitle")}
            </span>
            <h2 className="text-base font-semibold text-ink-900">
              {selectedTemplate.name[locale] || selectedTemplate.name.en}
            </h2>
          </div>
          <form action={applyTemplate}>
            <input type="hidden" name="template_id" value={selectedTemplate.id} />
            <input type="hidden" name="locale" value={locale} />
            <button
              type="submit"
              className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-brass-500 px-5 text-xs font-semibold text-ink-900 hover:bg-brass-400"
            >
              ✓ {t(dict, "services.applyBtn")}
            </button>
          </form>
        </div>

        {/* Services list in template */}
        <div className="mt-4 divide-y divide-line-200">
          {selectedTemplate.services.map((svc, idx) => (
            <div key={idx} className="flex items-center justify-between py-3">
              <div>
                <p className="font-medium text-sm text-ink-900">
                  {svc.name[locale] || svc.name.en}
                </p>
                <p className="text-xs text-ink-700">
                  {svc.duration_min} min · {svc.price_mode}
                </p>
              </div>
              <div className="text-right">
                <span className="nums text-sm font-semibold text-ink-900">
                  {svc.price_mode === "free"
                    ? "Free"
                    : svc.price_mode === "range"
                    ? `৳${svc.price_min.toLocaleString(il)} - ৳${(svc.price_max ?? 0).toLocaleString(il)}`
                    : `৳${svc.price_min.toLocaleString(il)}`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
