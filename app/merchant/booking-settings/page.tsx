import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getDict, t } from "@/lib/i18n";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, advance_percent, cancel_policy, slot_minutes")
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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-ink-900">{t(dict, "bset.title")}</h1>
        <p className="mt-1 text-sm text-ink-800">
          {t(dict, "bset.intro")}
        </p>
        <form action={saveSettings} className="mt-5 space-y-4">
          {[0, 1, 2, 3, 4, 5, 6].map((weekday) => {
            const h = byDay.get(weekday);
            const day = t(dict, `bset.d${weekday}`);
            return (
              <div
                key={weekday}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-line-200 px-3 py-2"
              >
                <label className="flex min-h-11 w-28 cursor-pointer items-center gap-2 text-sm text-ink-900">
                  <input
                    type="checkbox"
                    name={`open-${weekday}`}
                    defaultChecked={Boolean(h)}
                    className="h-4 w-4"
                  />
                  {day}
                </label>
                <input
                  type="time"
                  name={`start-${weekday}`}
                  defaultValue={h?.start_time ?? "10:00"}
                  className="min-h-11 nums rounded-lg border border-line-200 px-2 text-ink-900"
                />
                <span className="text-sm text-ink-800">{t(dict, "bset.from")}</span>
                <input
                  type="time"
                  name={`end-${weekday}`}
                  defaultValue={h?.end_time ?? "20:00"}
                  className="min-h-11 nums rounded-lg border border-line-200 px-2 text-ink-900"
                />
              </div>
            );
          })}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="slot_minutes" className="text-sm font-medium text-ink-900">
                {t(dict, "bset.slotLen")}
              </label>
              <input
                id="slot_minutes"
                name="slot_minutes"
                type="number"
                min="15"
                step="15"
                defaultValue={merchant.slot_minutes}
                className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
            </div>
            <div>
              <label htmlFor="advance_percent" className="text-sm font-medium text-ink-900">
                {t(dict, "bset.advance")}
              </label>
              <input
                id="advance_percent"
                name="advance_percent"
                type="number"
                min="0"
                max="100"
                defaultValue={merchant.advance_percent}
                className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
            </div>
            <div>
              <label htmlFor="cancel_policy" className="text-sm font-medium text-ink-900">
                {t(dict, "bset.cancelPolicy")}
              </label>
              <input
                id="cancel_policy"
                name="cancel_policy"
                placeholder={t(dict, "bset.cancelPolicyPh")}
                defaultValue={merchant.cancel_policy}
                className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
            </div>
          </div>

          <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400 sm:w-auto sm:px-6">
            {t(dict, "bset.save")}
          </button>
        </form>
      </section>
    </div>
  );
}