import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { connection } from "next/server";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";
import { getPublicIndustryLabel, getVerticalLabels } from "@/lib/vertical";
import { AnalyticsScripts } from "@/components/analytics-scripts";
import LanguageSwitcher from "@/components/language-switcher";
import { fetchGoogleCalendarBusySlots, mergeBusyRanges } from "@/lib/google-calendar";
import { decryptSecret } from "@/lib/secret-crypto";

async function getStore(slug: string) {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_public_storefront", { p_slug: slug });
  if (!data?.merchant) notFound();
  return {
    supabase,
    merchant: data.merchant,
    businessType: String(data.merchant.business_type || "general_service"),
    services: data.services ?? [],
    hours: data.hours ?? [],
    addons: data.addons ?? {},
  };
}

async function confirmBooking(formData: FormData) {
  "use server";
  const slug = String(formData.get("slug") || "").trim().slice(0, 82);
  const serviceId = String(formData.get("service_id") || "").trim();
  const startAt = String(formData.get("start_at") || "").trim();
  const name = String(formData.get("name") || "").trim().slice(0, 120);
  const phone = String(formData.get("phone") || "").trim().slice(0, 32);
  const couponCode = String(formData.get("coupon_code") || "").trim().toUpperCase().slice(0, 32);
  if (!slug || !serviceId || !startAt || !name || !phone)
    redirect(`/b/${slug}?err=missing&slot=${encodeURIComponent(startAt)}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_slug: slug,
    p_service: serviceId,
    p_start: startAt,
    p_name: name,
    p_phone: phone,
    p_coupon_code: couponCode || null,
  });
  if (error || data?.error)
    redirect(`/b/${slug}?err=${encodeURIComponent(data?.error ?? "failed")}&slot=${encodeURIComponent(startAt)}`);
  revalidatePath(`/b/${slug}`);
  redirect(
    `/b/${slug}?booked=1&at=${encodeURIComponent(startAt)}&svc=${encodeURIComponent(
      String(formData.get("service_name") || "").slice(0, 200)
    )}&name=${encodeURIComponent(name)}`
  );
}

function dayStr(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export const instant = false;

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    date?: string;
    slot?: string;
    service?: string;
    coupon?: string;
    err?: string;
    booked?: string;
    at?: string;
    svc?: string;
    name?: string;
  }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { supabase, merchant, businessType, services, hours: allHours, addons } = await getStore(slug);


  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);
  // Store's industry vocabulary — the customer sees this industry's words
  const vl = getVerticalLabels(businessType, locale);
  const industryLabel = getPublicIndustryLabel(businessType, locale);


  const date = sp.date ?? dayStr(0);
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  const hours = allHours.find((h: { weekday: number }) => h.weekday === weekday) ?? null;

  const { data: bookings } = await supabase.rpc("get_public_busy", { p_slug: slug, p_date: date });

  const slots: { iso: string; label: string }[] = [];
  if (hours) {
    const slotMin = merchant.slot_minutes ?? 30;
    const [sh, sm] = hours.start_time.split(":").map(Number);
    const [eh, em] = hours.end_time.split(":").map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;
    const busyBase: Array<[number, number]> = (bookings ?? []).map((b: { start_at: string; end_at: string }) => [
      new Date(b.start_at).getTime(),
      new Date(b.end_at).getTime(),
    ]);

    let busy = busyBase;
    try {
      const { data: gcal } = await supabase.rpc("get_public_google_calendar_ciphertext", { p_slug: slug });
      const googleToken = decryptSecret(gcal?.access_token_encrypted);
      if (gcal?.calendar_id && googleToken) {
        const extBusy = await fetchGoogleCalendarBusySlots(googleToken, gcal.calendar_id, date);
        busy = mergeBusyRanges(busyBase, extBusy);
      }
    } catch {
      // non-blocking
    }
    for (let m = startMin; m + slotMin <= endMin; m += slotMin) {
      const hh = String(Math.floor(m / 60)).padStart(2, "0");
      const mm = String(m % 60).padStart(2, "0");
      const s = new Date(date + "T" + hh + ":" + mm + ":00Z");
      const e = new Date(s.getTime() + slotMin * 60000);
      const clash = busy.some(([bs, be]) => s.getTime() < be && e.getTime() > bs);
      if (!clash && s.getTime() > Date.now())
        slots.push({ iso: s.toISOString(), label: hh + ":" + mm });
    }
  }

  const svc =
    sp.service && services?.find((s: { id: string }) => s.id === sp.service)
      ? services.find((s: { id: string }) => s.id === sp.service)!
      : null;

  const days = Array.from({ length: 14 }, (_, i) => dayStr(i));
  const brandInitial = merchant.name ? merchant.name.trim().charAt(0).toUpperCase() : "A";
  const svcName = (row: { name: string; name_en?: string | null; name_bn?: string | null }) =>
    locale === "bn" ? row.name_bn || row.name : row.name_en || row.name;

  const couponCode = sp.coupon ? sp.coupon.trim().toUpperCase() : null;
  let activeCoupon: { code: string; discount_percent: number } | null = null;
  if (couponCode) {
    const { data: couponRow } = await supabase.rpc("validate_public_coupon", { p_slug: slug, p_code: couponCode });
    if (couponRow) activeCoupon = couponRow;
  }

  return (
    <div className="min-h-dvh bg-[#080C0B] text-zinc-100 flex flex-col selection:bg-brass-500/30 selection:text-brass-300">
      <AnalyticsScripts
        metaPixelId={addons?.meta_pixel_id}
        gtmId={addons?.gtm_id}
      />

      {/* Top Customer Storefront Header Bar */}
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
                {industryLabel ? `${industryLabel} · ` : ""}{vl.instantBooking}
              </span>
            </div>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      {/* Main Booking Container */}
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 space-y-6">
        {activeCoupon && (
          <div className="rounded-xl border border-brass-500/40 bg-brass-500/10 px-4 py-3 text-xs text-brass-200 flex items-center justify-between">
            <span>
              Promo applied: <strong className="font-mono text-brass-300">{activeCoupon.code}</strong>
            </span>
            <span className="font-bold text-brass-300">{activeCoupon.discount_percent}% OFF</span>
          </div>
        )}
        {/* Booked Success Alert */}
        {sp.booked ? (
          <div
            role="alert"
            tabIndex={-1}
            className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 backdrop-blur-md shadow-xl text-zinc-100"
          >
            <div className="flex items-center gap-3 mb-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 text-lg font-bold">
                ✓
              </span>
              <div>
                <p className="font-bold text-emerald-400 text-base leading-tight">
                  {vl.bookedConfirmed}
                </p>
                <p className="text-xs text-zinc-300 mt-0.5">
                  {decodeURIComponent(sp.name || "")}, {t(dict, "b.welcome")}
                </p>
              </div>
            </div>
            <div className="mt-3 rounded-xl bg-black/40 border border-white/[0.08] p-3 text-xs space-y-1">
                <p className="text-white font-medium">
                  {decodeURIComponent(sp.svc || "")}
                </p>
              <p className="text-brass-400 font-mono nums">
                {new Date(decodeURIComponent(sp.at || "")).toLocaleString(il, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              <a
                href={`/b/${slug}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-semibold transition"
              >
                ← {vl.bookAnother.replace("← ", "")}
              </a>
            </div>
          </div>
        ) : null}

        {/* Error Alert */}
        {sp.err ? (
          <div
            role="alert"
            tabIndex={-1}
            className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-zinc-100 backdrop-blur-md"
          >
            <p className="font-semibold text-red-400 text-sm">
              {sp.err === "slot_taken"
                ? t(dict, "b.errSlotTaken")
                : sp.err === "missing"
                  ? t(dict, "b.errMissing")
                  : t(dict, "b.errGeneric")}
            </p>
            {sp.slot ? (
              <a
                href={`/b/${slug}?date=${sp.slot.slice(0, 10)}`}
                className="text-xs text-brass-400 hover:underline mt-1.5 inline-block font-medium"
              >
                {t(dict, "b.otherSlots")} →
              </a>
            ) : null}
          </div>
        ) : null}

        {/* Step 1: Select Service */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-5 backdrop-blur-xl shadow-xl space-y-3">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              {vl.chooseService}
            </h2>
            <span className="text-[11px] font-mono text-brass-400">
              {services?.length ?? 0}{" "}
              {locale === "bn" ? `টি ${vl.service}` : `${vl.servicePlural.toLowerCase()} available`}
            </span>
          </div>

          <div className="space-y-2">
            {services?.length ? (
              services.map((s: { id: string; name: string; name_en?: string | null; name_bn?: string | null; price_min?: number | null; price_max?: number | null; duration_min: number; price_mode?: string }) => {
                const isSelected = svc?.id === s.id;
                return (
                  <a
                    key={s.id}
                    href={`/b/${slug}?service=${s.id}${sp.date ? `&date=${sp.date}` : ""}${sp.slot ? `&slot=${sp.slot}` : ""}`}
                    className={`group relative flex items-center justify-between p-3.5 rounded-xl border transition-all duration-150 cursor-pointer ${isSelected
                        ? "border-brass-400 bg-brass-500/15 text-white shadow-md shadow-brass-500/10 ring-1 ring-brass-400/40"
                        : "border-white/[0.08] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.06] hover:border-white/[0.18]"
                      }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white group-hover:text-brass-300 transition-colors">
                          {svcName(s)}
                        </span>
                        {isSelected && (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brass-400 text-ink-950 text-[10px] font-black">
                            ✓
                          </span>
                        )}
                      </div>
                      <span className="nums block text-xs font-mono text-brass-400 mt-1">
                        {s.price_mode === "quote"
                          ? t(dict, "b.onQuote")
                          : `৳${Number(s.price_min).toLocaleString()}${s.price_max ? `–৳${Number(s.price_max).toLocaleString()}` : ""}`}{" "}
                        <span className="text-zinc-300 font-sans">· {s.duration_min} {t(dict, "b.minutes")}</span>
                      </span>
                    </div>

                    <div className="shrink-0 pl-3">
                      <span
                        className={`text-xs px-2.5 py-1 rounded-lg font-semibold transition ${isSelected
                            ? "bg-brass-400 text-ink-950 font-bold"
                            : "bg-white/[0.05] text-zinc-200 group-hover:bg-white/[0.1] group-hover:text-white"
                          }`}
                      >
                        {isSelected ? t(dict, "b.selected") : t(dict, "b.select")}
                      </span>
                    </div>
                  </a>
                );
              })
            ) : (
              <p className="text-sm text-zinc-400 text-center py-4">
                {t(dict, "b.noServices")}
              </p>
            )}
          </div>
        </section>

        {/* Step 2: Date & Slot Selection */}
        {svc ? (
          <section className="rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-5 backdrop-blur-xl shadow-xl space-y-4 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                {t(dict, "b.step2")}
              </h2>
              <span className="text-[11px] font-mono text-zinc-300">
                {t(dict, "b.selectedPrefix")} <span className="text-brass-400 font-semibold">{svcName(svc)}</span>
              </span>
            </div>

            {/* Date Carousel Pills */}
            <div>
              <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
                {days.map((d) => {
                  const isCurrentDate = d === date;
                  const dateObj = new Date(d + "T00:00:00Z");
                  const dayName = dateObj.toLocaleDateString(il, { weekday: "short" });
                  const dayNum = dateObj.toLocaleDateString(il, { day: "numeric", month: "short" });

                  return (
                    <a
                      key={d}
                      href={`/b/${slug}?service=${svc.id}&date=${d}`}
                      className={`nums flex flex-col items-center justify-center min-w-[70px] py-2.5 px-3 rounded-xl border transition-all shrink-0 cursor-pointer text-center ${isCurrentDate
                          ? "border-brass-400 bg-gradient-to-b from-brass-400 to-brass-500 text-ink-950 font-bold shadow-lg shadow-brass-500/20 scale-[1.02]"
                          : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08] hover:text-white hover:border-white/[0.18]"
                        }`}
                    >
                      <span className={`text-[10px] uppercase font-bold tracking-wider ${isCurrentDate ? "text-ink-950/80" : "text-zinc-400"}`}>
                        {dayName}
                      </span>
                      <span className={`text-sm font-bold font-mono mt-0.5 ${isCurrentDate ? "text-ink-950" : "text-zinc-100"}`}>
                        {dayNum}
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>

            {/* Time Slot Grid */}
            <div>
              <span className="text-xs font-semibold text-zinc-400 block mb-2">
                {vl.isBn
                  ? `${vl.booking}-এর ফাঁকা সময়`
                  : `Available ${vl.bookingPlural.toLowerCase()}`}
              </span>
              {slots.length ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {slots.map((s) => {
                    const isSlotSelected = sp.slot === s.iso;
                    return (
                      <a
                        key={s.iso}
                        href={`/b/${slug}?service=${svc.id}&date=${date}&slot=${encodeURIComponent(s.iso)}`}
                        className={`nums flex items-center justify-center min-h-[42px] px-3 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer ${isSlotSelected
                            ? "border-brass-400 bg-brass-500 text-ink-950 shadow-md shadow-brass-500/25 ring-1 ring-brass-400"
                            : "border-white/[0.08] bg-white/[0.03] text-zinc-200 hover:border-brass-500/50 hover:text-white hover:bg-white/[0.08]"
                          }`}
                      >
                        {s.label}
                      </a>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/[0.15] p-6 text-center text-xs text-zinc-200 bg-black/40">
                  <p className="font-semibold text-zinc-200">{t(dict, "b.noSlots")}</p>
                  <p className="text-[11px] text-zinc-300 mt-1">{t(dict, "b.otherDate")}</p>
                </div>
              )}
            </div>
          </section>
        ) : null}

        {/* Step 3: Customer Details & Confirmation Form */}
        {svc && sp.slot ? (
          <section className="rounded-2xl border border-white/[0.12] bg-[#121915]/95 p-6 backdrop-blur-xl shadow-2xl space-y-5 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                {t(dict, "b.step3")}
              </h2>
              <span className="text-[11px] font-semibold text-brass-400">
                {t(dict, "b.finalStep")}
              </span>
            </div>

            {/* Recap Card */}
            <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-4 flex items-center justify-between">
              <div>
                <span className="font-bold text-white text-sm block">
                  {svcName(svc)}
                </span>
                <span className="text-xs text-zinc-400 block mt-0.5">
                  {new Date(sp.slot).toLocaleDateString(il, { weekday: "short", month: "short", day: "numeric" })} · {sp.slot.slice(11, 16)} ({svc.duration_min} min)
                </span>
              </div>
              <div className="text-right">
                <span className="text-base font-bold text-brass-400 font-mono block">
                  {svc.price_mode === "quote" ? t(dict, "b.onQuote") : `৳${Number(svc.price_min).toLocaleString()}`}
                </span>
                <span className="text-[10px] text-zinc-400 block">{t(dict, "b.total")}</span>
              </div>
            </div>

            <form action={confirmBooking} className="space-y-4">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="service_id" value={svc.id} />
              <input type="hidden" name="service_name" value={svc.name} />
              <input type="hidden" name="service_price" value={String(svc.price_min ?? 0)} />
              <input type="hidden" name="coupon_code" value={activeCoupon?.code ?? ""} />
              <input type="hidden" name="start_at" value={sp.slot} />

              <div>
                <label
                  htmlFor="name"
                  className="text-xs font-semibold text-zinc-300 uppercase tracking-wider block mb-1.5"
                >
                  {t(dict, "b.nameLabel")}
                </label>
                <input
                  id="name"
                  name="name"
                  required
                  placeholder="e.g. Farhana Ahmed"
                  className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-brass-500 focus:outline-none focus:ring-1 focus:ring-brass-500/50 transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="phone"
                  className="text-xs font-semibold text-zinc-300 uppercase tracking-wider block mb-1.5"
                >
                  {t(dict, "b.phoneLabel")}
                </label>
                <input
                  id="phone"
                  name="phone"
                  inputMode="tel"
                  required
                  placeholder={t(dict, "b.phonePh")}
                  className="min-h-11 nums w-full rounded-xl border border-white/[0.12] bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-brass-500 focus:outline-none focus:ring-1 focus:ring-brass-500/50 transition-all"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="metallic-brass-btn w-full py-3.5 rounded-xl text-ink-950 font-black text-sm tracking-wide shadow-lg shadow-brass-500/25 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{t(dict, "b.confirm")}</span>
                  <span>→</span>
                </button>
              </div>

              <p className="text-[11px] text-zinc-400 text-center leading-relaxed">
                {t(dict, "b.consent")}
              </p>
            </form>
          </section>
        ) : null}

        {/* Footer info */}
        <footer className="text-center py-6 text-xs text-zinc-400 space-y-1">
          <p>{t(dict, "b.poweredBy")}</p>
        </footer>
      </main>
    </div>
  );
}
