import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getDict, t } from "@/lib/i18n";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { randomBytes } from "crypto";
import { industrySelectionValue, isValidIndustrySelection } from "@/lib/vertical";

async function createMerchant(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const name = String(formData.get("name") || "").trim().slice(0, 160);
  const businessType = industrySelectionValue(String(formData.get("business_type") || ""), String(formData.get("custom_industry") || ""));
  const service = String(formData.get("service") || "").trim().slice(0, 200);
  const price = Math.min(10_000_000, Math.max(0, Number(formData.get("price") || 0) || 0));
  const duration = [15,30,45,60,90,120,180].includes(Number(formData.get("duration"))) ? Number(formData.get("duration")) : 60;
  const template = BUSINESS_TEMPLATES.find((tpl) => tpl.id === businessType);

  if (!name || !isValidIndustrySelection(businessType) || (!template && (!service || price <= 0))) redirect("/onboarding?err=missing");

  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "store";
  const slug = `${baseSlug}-${randomBytes(4).toString("hex")}`;

  const { data: merch, error: mErr } = await supabase
    .from("merchants")
    .insert({
      owner_email: user.email.toLowerCase(),
      name,
      slug,
      business_type: businessType,
      advance_percent: template?.rules?.advance_percent ?? 0,
      cancel_policy: template?.rules?.cancel_policy ?? "",
    })
    .select("id")
    .single();
  if (mErr) redirect("/onboarding?err=create_failed");

  const servicesToInsert: Array<Record<string, unknown>> = [];
  if (template) {
    for (const s of template.services) {
      servicesToInsert.push({
        merchant_id: merch!.id,
        name: s.name.en,
        price_mode: s.price_mode,
        price_min: s.price_min,
        price_max: s.price_max ?? null,
        duration_min: s.duration_min,
      });
    }
  }
  if (service && price > 0) {
    const alreadyExists = servicesToInsert.some(
      (s) => String(s.name).toLowerCase() === service.toLowerCase()
    );
    if (!alreadyExists) {
      servicesToInsert.unshift({
        merchant_id: merch!.id,
        name: service,
        price_mode: "fixed",
        price_min: price,
        duration_min: duration,
      });
    }
  }

  if (servicesToInsert.length > 0) {
    const { error: sErr } = await supabase.from("services").insert(servicesToInsert);
    if (sErr) {
      await supabase.from("merchants").delete().eq("id", merch!.id);
      redirect("/onboarding?err=create_failed");
    }
  }

  const { error: hErr } = await supabase.from("booking_hours").insert(
    [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
      merchant_id: merch!.id,
      weekday,
      start_time: "10:00",
      end_time: "20:00",
    }))
  );
  if (hErr) {
    await supabase.from("merchants").delete().eq("id", merch!.id);
    redirect("/onboarding?err=create_failed");
  }

  revalidatePath("/merchant");
  redirect("/merchant");
}

export const instant = false;

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = getDict(locale);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#080C0B] px-4 py-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-zinc-100 selection:bg-brass-500/30 selection:text-brass-300">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#121915]/95 p-5 sm:p-7 shadow-2xl backdrop-blur-2xl">
        <div className="mb-6 flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-500 text-lg font-black text-ink-950 shadow-sm shadow-brass-500/20">
              এ
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold tracking-tight text-white">এজাক্স</span>
              <span className="text-[10px] font-bold text-brass-400 uppercase tracking-widest">SETUP</span>
            </div>
          </div>
          <span className="text-[11px] font-medium text-zinc-500">Step 1 of 1</span>
        </div>

        <h1 className="text-lg font-bold text-white tracking-tight">
          {t(dict, "ob.title")}
        </h1>
        <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
          {t(dict, "ob.intro")}
        </p>
        <form action={createMerchant} className="mt-5 space-y-4">
          <div>
            <label htmlFor="business_type" className="text-xs font-semibold text-zinc-300 block mb-1">
              {locale === "bn" ? "আপনার সার্ভিসের ধরন নির্বাচন করুন" : "Your Service / Business Type"}
            </label>
            <select
              id="business_type"
              name="business_type"
              required
              defaultValue=""
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white focus:outline-none focus:border-brass-500"
            >
              <option value="" disabled>{locale === "bn" ? "ইন্ডাস্ট্রি নির্বাচন করুন" : "Select industry"}</option>
              {BUSINESS_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {locale === "bn" ? `${tpl.name.bn} (${tpl.name.en})` : tpl.name.en}
                </option>
              ))}
              <option value="general_service">
                {locale === "bn" ? "অন্যান্য (নিচে প্রকৃত নাম লিখুন)" : "Other (write the actual name below)"}
              </option>
            </select>
            <label htmlFor="custom_industry" className="mt-2 block text-xs font-semibold text-zinc-300">
              {locale === "bn" ? "অন্যান্য হলে প্রকৃত ইন্ডাস্ট্রির নাম" : "If Other, write the actual industry name"}
            </label>
            <input
              id="custom_industry"
              name="custom_industry"
              maxLength={72}
              placeholder={locale === "bn" ? "যেমন: হোম টিউশন সার্ভিস" : "e.g. Home Tuition Service"}
              className="mt-1 min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
            />
          </div>
          <div>
            <label htmlFor="name" className="text-xs font-semibold text-zinc-300 block mb-1">
              {t(dict, "ob.nameLabel")}
            </label>
            <input
              id="name"
              name="name"
              required
              placeholder={t(dict, "ob.namePh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
            />
          </div>
          <div>
            <label htmlFor="service" className="text-xs font-semibold text-zinc-300 block mb-1">
              {t(dict, "ob.serviceLabel")}
            </label>
            <input
              id="service"
              name="service"
              required
              placeholder={t(dict, "ob.servicePh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
            />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="price" className="text-xs font-semibold text-zinc-300 block mb-1">
                {t(dict, "ob.priceLabel")}
              </label>
              <input
                id="price"
                name="price"
                type="number"
                min="1"
                required
                defaultValue="1500"
                className="min-h-11 nums w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
              />
            </div>
            <div className="flex-1">
              <label htmlFor="duration" className="text-xs font-semibold text-zinc-300 block mb-1">
                {t(dict, "ob.durationLabel")}
              </label>
              <input
                id="duration"
                name="duration"
                type="number"
                min="15"
                step="15"
                defaultValue="60"
                className="min-h-11 nums w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
              />
            </div>
          </div>
          {sp.err ? <p className="text-xs text-rose-400">{sp.err === "missing" ? t(dict, "ob.errMissing") : sp.err}</p> : null}
          <button className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]">
            {t(dict, "ob.create")}
          </button>
        </form>
      </div>
    </main>
  );
}