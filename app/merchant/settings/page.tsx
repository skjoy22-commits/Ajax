import { revalidatePath } from "next/cache";
import { getLocale, getDict, t } from "@/lib/i18n";
import { StaffPanel } from "./staff-panel";
import { AiConfigPanel } from "./ai-config-panel";
import { GcalPanel } from "./gcal-panel";
import { IntegrationKeyPanel } from "./integration-key-panel";
import { requireMerchantAccess } from "@/lib/merchant-auth";
import { getIndustryLabel } from "@/lib/vertical";

async function getMerchant() {
  return requireMerchantAccess("settings");
}

async function updateStore(formData: FormData) {
  "use server";
  const name = String(formData.get("name") || "").trim().slice(0, 160);
  if (!name) return;

  const { supabase, merchant, role } = await getMerchant();
  if (role !== "owner") return;
  await supabase.from("merchants").update({ name }).eq("id", merchant.id);
  revalidatePath("/merchant/settings");
  revalidatePath("/merchant");
}

async function toggleMitra(formData: FormData) {
  "use server";
  const paused = formData.get("mitra_paused") === "1";
  const { supabase, merchant, role } = await getMerchant();
  if (role !== "owner") return;
  await supabase
    .from("merchants")
    .update({ mitra_paused: paused })
    .eq("id", merchant.id);

  revalidatePath("/merchant/settings");
}

async function updateAddons(formData: FormData) {
  "use server";
  const meta_pixel_id = String(formData.get("meta_pixel_id") || "").trim().slice(0, 32);
  const gtm_id = String(formData.get("gtm_id") || "").trim().toUpperCase().slice(0, 32);
  const { supabase, merchant, role } = await getMerchant();
  if (role !== "owner") return;
  if ((meta_pixel_id && !/^\d{5,32}$/.test(meta_pixel_id)) ||
      (gtm_id && !/^GTM-[A-Z0-9]{4,20}$/.test(gtm_id))) return;
  await supabase.from("merchant_addons").upsert({
    merchant_id: merchant.id,
    meta_pixel_id: meta_pixel_id || null,
    gtm_id: gtm_id || null,
    updated_at: new Date().toISOString(),
  });

  revalidatePath("/merchant/settings");
}

export default async function SettingsPage() {
  const { supabase, merchant } = await getMerchant();

  const { data: addons } = await supabase
    .from("merchant_addons")
    .select("meta_pixel_id, gtm_id")
    .eq("merchant_id", merchant.id)
    .maybeSingle();

  const locale = await getLocale();
  const dict = getDict(locale);

  return (
    <div className="max-w-5xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-brass-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-600">Settings Hub</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">{t(dict, "set.title")}</h1>
        <p className="text-sm text-ink-700">{t(dict, "set.intro")}</p>
      </div>

      {/* Grid: Left Column (AI & Addons) + Right Column (Store & Security) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left Column */}
        <div className="space-y-6">
          {/* Mitra AI Master Toggle Card */}
          <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm transition-all hover:border-line-300">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      merchant.mitra_paused ? "bg-err-500" : "bg-ok-500 animate-pulse"
                    }`}
                  />
                  <h2 className="text-base font-semibold text-ink-900">
                    {t(dict, "set.pauseTitle")}
                  </h2>
                </div>
                <p className="text-xs text-ink-700">
                  {merchant.mitra_paused ? t(dict, "set.pausedDesc") : t(dict, "set.activeDesc")}
                </p>
              </div>
              <form action={toggleMitra}>
                <input
                  type="hidden"
                  name="mitra_paused"
                  value={merchant.mitra_paused ? "0" : "1"}
                />
                <button
                  type="submit"
                  className={`inline-flex min-h-9 cursor-pointer items-center rounded-xl px-4 text-xs font-semibold shadow-xs transition ${
                    merchant.mitra_paused
                      ? "bg-ok-500 text-white hover:bg-ok-600"
                      : "bg-ink-900 text-paper-50 hover:bg-ink-800"
                  }`}
                >
                  {merchant.mitra_paused ? t(dict, "set.resumeBtn") : t(dict, "set.pauseBtn")}
                </button>
              </form>
            </div>
            <div className="mt-4 rounded-xl border border-line-200/60 bg-paper-50 p-3 text-xs text-ink-700">
              <div className="flex items-center justify-between">
                <span>Mitra AI Assistant Engine</span>
                <span className="font-semibold text-ok-600">v2.4 Active</span>
              </div>
            </div>
          </section>

          {/* Add-ons & Tracking Pixels (Meta Pixel + GTM) */}
          <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm transition-all hover:border-line-300">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-ink-900">{t(dict, "addons.title")}</h2>
                <p className="mt-0.5 text-xs text-ink-700">{t(dict, "addons.desc")}</p>
              </div>
              <span className="rounded-full bg-paper-100 px-2.5 py-0.5 text-[11px] font-medium text-ink-700 border border-line-200">
                Integrations
              </span>
            </div>

            <form action={updateAddons} className="mt-5 space-y-4">
              <div>
                <label htmlFor="meta_pixel_id" className="text-xs font-semibold text-ink-800 block">
                  {t(dict, "addons.metaPixel")}
                </label>
                <div className="mt-1 flex rounded-xl border border-line-200 bg-white focus-within:border-brass-500 focus-within:ring-1 focus-within:ring-brass-500">
                  <span className="inline-flex items-center px-3 text-xs font-mono text-ink-500 border-r border-line-200 bg-paper-50 rounded-l-xl">
                    ID
                  </span>
                  <input
                    id="meta_pixel_id"
                    name="meta_pixel_id"
                    defaultValue={addons?.meta_pixel_id ?? ""}
                    placeholder={t(dict, "addons.metaPixelHint")}
                    className="w-full px-3 py-2 text-xs font-mono text-ink-900 bg-transparent focus:outline-none rounded-r-xl"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="gtm_id" className="text-xs font-semibold text-ink-800 block">
                  {t(dict, "addons.gtm")}
                </label>
                <div className="mt-1 flex rounded-xl border border-line-200 bg-white focus-within:border-brass-500 focus-within:ring-1 focus-within:ring-brass-500">
                  <span className="inline-flex items-center px-3 text-xs font-mono text-ink-500 border-r border-line-200 bg-paper-50 rounded-l-xl">
                    GTM-
                  </span>
                  <input
                    id="gtm_id"
                    name="gtm_id"
                    defaultValue={addons?.gtm_id ?? ""}
                    placeholder={t(dict, "addons.gtmHint")}
                    className="w-full px-3 py-2 text-xs font-mono text-ink-900 bg-transparent focus:outline-none rounded-r-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="inline-flex min-h-9 cursor-pointer items-center rounded-xl bg-brass-500 px-4 text-xs font-semibold text-ink-900 hover:bg-brass-400 shadow-xs transition"
                >
                  {t(dict, "addons.save")}
                </button>
              </div>
            </form>
          </section>

          {/* Booking Page Settings link card */}
          <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-ink-900">{t(dict, "set.bookingTitle")}</h2>
            <p className="mt-1 text-xs text-ink-700">{t(dict, "set.bookingIntro")}</p>
            <div className="mt-4">
              <a
                href="/merchant/booking-settings"
                className="inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-line-200 bg-paper-50 px-4 text-xs font-medium text-ink-900 hover:bg-white transition"
              >
                {t(dict, "set.goBooking")} &rarr;
              </a>
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Store Profile Card */}
          <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm transition-all hover:border-line-300">
            <h2 className="text-base font-semibold text-ink-900">{t(dict, "set.storeTitle")}</h2>
            <p className="mt-0.5 text-xs text-ink-700">Manage business identity and public booking slug.</p>

            <form action={updateStore} className="mt-5 space-y-4">
              <div>
                <label htmlFor="name" className="text-xs font-semibold text-ink-800 block">
                  {t(dict, "set.nameLabel")}
                </label>
                <input
                  id="name"
                  name="name"
                  defaultValue={merchant.name}
                  required
                  className="mt-1 w-full rounded-xl border border-line-200 px-3 py-2 text-xs text-ink-900 focus:outline-none focus:ring-1 focus:ring-brass-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-800 block">{locale === "bn" ? "ইন্ডাস্ট্রি / ব্যবসার ধরন" : "Industry / Business type"}</label>
                <div className="mt-1 flex items-center rounded-xl border border-brass-500/30 bg-brass-500/10 px-3 py-2">
                  <span className="truncate text-xs font-bold text-ink-900">{getIndustryLabel(merchant.business_type, locale)}</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-800 block">{t(dict, "set.slugLabel")}</label>
                <div className="mt-1 flex items-center rounded-xl border border-line-200 bg-paper-50 px-3 py-2">
                  <span className="text-xs text-ink-500 font-mono">/book/</span>
                  <span className="text-xs font-mono font-semibold text-ink-800">{merchant.slug}</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-800 block">{t(dict, "set.ownerLabel")}</label>
                <input
                  disabled
                  value={merchant.owner_email ?? ""}
                  className="mt-1 w-full rounded-xl border border-line-200 bg-paper-50 px-3 py-2 text-xs text-ink-600 font-mono cursor-not-allowed"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="inline-flex min-h-9 cursor-pointer items-center rounded-xl bg-ink-900 px-4 text-xs font-semibold text-paper-50 hover:bg-ink-800 shadow-xs transition"
                >
                  {t(dict, "set.save")}
                </button>
              </div>
            </form>
          </section>

          {/* API Key / Webhook Integration Token */}
          <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm transition-all hover:border-line-300">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-ink-900">{t(dict, "set.keyTitle")}</h2>
                <p className="mt-0.5 text-xs text-ink-700">{t(dict, "set.keyDesc")}</p>
              </div>
              <span className="rounded-full bg-brass-100/60 px-2 py-0.5 text-[10px] font-semibold text-brass-700">
                LIVE KEY
              </span>
            </div>

            <IntegrationKeyPanel />
          </section>

          <StaffPanel />
          <AiConfigPanel />
          <GcalPanel />
        </div>
      </div>
    </div>
  );
}