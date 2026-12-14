import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getDict, t } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, business_type, advance_percent, cancel_policy, slot_minutes")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

async function saveSettings(formData: FormData) {
  "use server";
  const { supabase, merchant } = await getMerchant();
  await supabase
    .from("merchants")
    .update({
      advance_percent: Number(formData.get("advance_percent") || 0),
      cancel_policy: String(formData.get("cancel_policy") || ""),
      slot_minutes: Number(formData.get("slot_minutes") || 30),
    })
    .eq("id", merchant.id);

  for (const weekday of [0, 1, 2, 3, 4, 5, 6]) {
    const open = formData.get(`open-${weekday}`) === "on";
    const start = String(formData.get(`start-${weekday}`) || "10:00");
    const end = String(formData.get(`end-${weekday}`) || "20:00");
    if (open) {
      await supabase.from("booking_hours").upsert(
        { merchant_id: merchant.id, weekday, start_time: start, end_time: end },
        { onConflict: "merchant_id,weekday" }
      );
    } else {
      await supabase
        .from("booking_hours")
        .delete()
        .eq("merchant_id", merchant.id)
        .eq("weekday", weekday);
    }
  }
  revalidatePath("/merchant/booking-settings");
}

export default async function BookingSettingsPage() {
  const { supabase, merchant } = await getMerchant();
  const { data: hours } = await supabase
    .from("booking_hours")
    .select("weekday, start_time, end_time")
    .eq("merchant_id", merchant.id);

  const byDay = new Map((hours ?? []).map((h) => [h.weekday, h]));

  const locale = await getLocale();
  const dict = getDict(locale);
  const vl = getVerticalLabels(merchant.business_type, locale);

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1 border-b border-line-200 pb-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-brass-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-600">Availability</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">{vl.bookingSettingsTitle}</h1>
        <p className="text-xs text-ink-700">{vl.availabilityIntro}</p>
      </div>

      <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-xs">
        <form action={saveSettings} className="space-y-6">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-600 mb-3">Weekly Schedule</h2>
            <div className="space-y-2">
              {[0, 1, 2, 3, 4, 5, 6].map((weekday) => {
                const h = byDay.get(weekday);
                const day = t(dict, `bset.d${weekday}`);
                return (
                  <div
                    key={weekday}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 transition hover:border-brass-500/40 hover:bg-white/[0.06]"
                  >
                    <label className="flex items-center gap-3 text-xs font-semibold text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        name={`open-${weekday}`}
                        defaultChecked={Boolean(h)}
                        className="h-4 w-4 rounded border-white/20 bg-white/5 text-brass-500 focus:ring-brass-500"
                      />
                      <span className="w-24 text-zinc-100">{day}</span>
                    </label>
                    <div className="flex items-center gap-2 text-xs">
                      <input
                        type="time"
                        name={`start-${weekday}`}
                        defaultValue={h?.start_time ?? "10:00"}
                        className="nums rounded-lg border border-white/[0.1] bg-[#121915] px-2.5 py-1 text-xs text-zinc-100 focus:outline-none focus:ring-1 focus:ring-brass-500"
                      />
                      <span className="text-zinc-400 font-medium">{t(dict, "bset.from")}</span>
                      <input
                        type="time"
                        name={`end-${weekday}`}
                        defaultValue={h?.end_time ?? "20:00"}
                        className="nums rounded-lg border border-white/[0.1] bg-[#121915] px-2.5 py-1 text-xs text-zinc-100 focus:outline-none focus:ring-1 focus:ring-brass-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/[0.08] pt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
              {vl.isBn ? `${vl.booking} নিয়ম` : `${vl.booking} Rules`}
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="slot_minutes" className="text-xs font-semibold text-zinc-300 block">
                  {t(dict, "bset.slotLen")}
                </label>
                <input
                  id="slot_minutes"
                  name="slot_minutes"
                  type="number"
                  min="15"
                  step="15"
                  defaultValue={merchant.slot_minutes}
                  className="nums mt-1 w-full rounded-xl border border-white/[0.1] bg-[#121915] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-1 focus:ring-brass-500"
                />
              </div>
              <div>
                <label htmlFor="advance_percent" className="text-xs font-semibold text-zinc-300 block">
                  {t(dict, "bset.advance")}
                </label>
                <input
                  id="advance_percent"
                  name="advance_percent"
                  type="number"
                  min="0"
                  max="100"
                  defaultValue={merchant.advance_percent}
                  className="nums mt-1 w-full rounded-xl border border-white/[0.1] bg-[#121915] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-1 focus:ring-brass-500"
                />
              </div>
              <div>
                <label htmlFor="cancel_policy" className="text-xs font-semibold text-zinc-300 block">
                  {t(dict, "bset.cancelPolicy")}
                </label>
                <input
                  id="cancel_policy"
                  name="cancel_policy"
                  placeholder={t(dict, "bset.cancelPolicyPh")}
                  defaultValue={merchant.cancel_policy}
                  className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#121915] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-brass-500"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex min-h-9 cursor-pointer items-center rounded-xl bg-ink-900 px-4 text-xs font-semibold text-paper-50 hover:bg-ink-800 shadow-xs transition"
            >
              {t(dict, "bset.save")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}