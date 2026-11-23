import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";

async function getStore(slug: string) {
  const supabase = await createClient();
  const { data: merchant } = await supabase
    .from("public_merchants")
    .select("id, name, slot_minutes, advance_percent")
    .eq("slug", slug)
    .maybeSingle();
  if (!merchant) redirect("/404");
  return { supabase, merchant };
}

async function confirmBooking(formData: FormData) {
  "use server";
  const slug = String(formData.get("slug") || "");
  const serviceId = String(formData.get("service_id") || "");
  const startAt = String(formData.get("start_at") || "");
  const name = String(formData.get("name") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  if (!slug || !serviceId || !startAt || !name || !phone)
    redirect(`/b/${slug}?err=missing&slot=${encodeURIComponent(startAt)}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_slug: slug,
    p_service: serviceId,
    p_start: startAt,
    p_name: name,
    p_phone: phone,
  });
  if (error || data?.error)
    redirect(
      `/b/${slug}?err=${data?.error ?? "failed"}&slot=${encodeURIComponent(startAt)}`
    );
  revalidatePath(`/b/${slug}`);
  redirect(
    `/b/${slug}?booked=1&at=${encodeURIComponent(startAt)}&svc=${encodeURIComponent(
      String(formData.get("service_name") || "")
    )}&name=${encodeURIComponent(name)}`
  );
}

function dayStr(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

// পাবলিক বুকিং = প্রতি-রিকোয়েস্ট ফ্রেশ ডেটা (Next 16 cache components)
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
    err?: string;
    booked?: string;
    at?: string;
    svc?: string;
    name?: string;
  }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { supabase, merchant } = await getStore(slug);

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);

  const { data: services } = await supabase
    .from("public_services")
    .select("id, name, price_mode, price_min, price_max, duration_min")
    .eq("merchant_id", merchant.id)
    .eq("active", true)
    .order("name");

  const date = sp.date ?? dayStr(0);
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  const { data: hours } = await supabase
    .from("public_hours")
    .select("start_time, end_time")
    .eq("merchant_id", merchant.id)
    .eq("weekday", weekday)
    .maybeSingle();

  const { data: bookings } = await supabase
    .from("public_busy")
    .select("start_at, end_at")
    .eq("merchant_id", merchant.id)
    .neq("status", "cancelled")
    .gte("start_at", date + "T00:00:00Z")
    .lt("start_at", date + "T23:59:59Z");

  const slots: { iso: string; label: string }[] = [];
  if (hours) {
    const slotMin = merchant.slot_minutes ?? 30;
    const [sh, sm] = hours.start_time.split(":").map(Number);
    const [eh, em] = hours.end_time.split(":").map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;
    const busy = (bookings ?? []).map((b) => [
      new Date(b.start_at).getTime(),
      new Date(b.end_at).getTime(),
    ]);
    for (let m = startMin; m + slotMin <= endMin; m += slotMin) {
      const hh = String(Math.floor(m / 60)).padStart(2, "0");
      const mm = String(m % 60).padStart(2, "0");
      const s = new Date(date + "T" + hh + ":" + mm + ":00Z");
      const e = new Date(s.getTime() + slotMin * 60000);
      const clash = busy.some(([bs, be]) => s.getTime() < be && e.getTime() > bs);
      // eslint-disable-next-line react-hooks/purity -- RSC: ফাঁকা-স্লট দেখাতে "এখন" দরকার (request-time)
      if (!clash && s.getTime() > Date.now())
        slots.push({ iso: s.toISOString(), label: hh + ":" + mm });
    }
  }

  const svc =
    sp.service && services?.find((s) => s.id === sp.service)
      ? services.find((s) => s.id === sp.service)!
      : null;

  const days = Array.from({ length: 14 }, (_, i) => dayStr(i));

  // JSX-HERE
  return (
    <main className="mx-auto max-w-md px-4 py-8">
      {sp.booked ? (
        <div role="alert" tabIndex={-1} className="mb-6 rounded-2xl border border-ok-500/40 bg-ok-500/10 p-5">
          <p className="font-semibold text-ok-600">{t(dict, "b.bookedTitle")}</p>
          <p className="mt-1 text-sm text-ink-900">
            {decodeURIComponent(sp.svc || "")} — <span className="nums">{new Date(decodeURIComponent(sp.at || "")).toLocaleString(il)}</span>
          </p>
          <p className="mt-1 text-sm text-ink-800">
            {decodeURIComponent(sp.name || "")}, {t(dict, "b.welcome")}
          </p>
        </div>
      ) : null}

      {sp.err ? (
        <div role="alert" tabIndex={-1} className="mb-6 rounded-2xl border border-err-500/40 bg-err-500/10 p-4">
          <p className="font-semibold text-err-500">
            {sp.err === "slot_taken"
              ? t(dict, "b.errSlotTaken")
              : sp.err === "missing"
                ? t(dict, "b.errMissing")
                : t(dict, "b.errGeneric")}
          </p>
          {sp.slot ? (
            <a href={`/b/${slug}?date=${sp.slot.slice(0, 10)}`} className="text-sm text-ink-800 underline">
              {t(dict, "b.otherSlots")}
            </a>
          ) : null}
        </div>
      ) : null}

      <header className="mb-6">
        <p className="text-sm font-semibold text-ink-700">{t(dict, "b.eyebrow")}</p>
        <h1 className="text-2xl font-bold text-ink-900">{merchant.name}</h1>
      </header>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-ink-900">{t(dict, "b.step1")}</h2>
        <div className="space-y-2">
          {services?.length ? (
            services.map((s) => (
              <a
                key={s.id}
                href={`/b/${slug}?service=${s.id}${sp.date ? `&date=${sp.date}` : ""}${sp.slot ? `&slot=${sp.slot}` : ""}`}
                className={`block min-h-11 cursor-pointer rounded-xl border p-3 ${
                  svc?.id === s.id ? "border-brass-500 bg-brass-100" : "border-line-200 bg-white hover:bg-paper-100"
                }`}
              >
                <span className="font-medium text-ink-900">{s.name}</span>
                <span className="nums block text-sm text-ink-800">
                  {s.price_mode === "quote"
                    ? t(dict, "b.onQuote")
                    : `৳${Number(s.price_min)}${s.price_max ? `–৳${Number(s.price_max)}` : ""}`}{" "}
                  · {s.duration_min} {t(dict, "b.minutes")}
                </span>
              </a>
            ))
          ) : (
            <p className="text-sm text-ink-800">{t(dict, "b.noServices")}</p>
          )}
        </div>
      </section>

      {svc ? (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-ink-900">{t(dict, "b.step2")}</h2>
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {days.map((d) => (
              <a
                key={d}
                href={`/b/${slug}?service=${svc.id}&date=${d}`}
                className={`nums inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-lg border px-3 text-sm ${
                  d === date ? "border-brass-500 bg-brass-100 text-ink-900" : "border-line-200 bg-white text-ink-800 hover:bg-paper-100"
                }`}
              >
                {d.slice(5)}
              </a>
            ))}
          </div>
          {slots.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((s) => (
                <a
                  key={s.iso}
                  href={`/b/${slug}?service=${svc.id}&date=${date}&slot=${encodeURIComponent(s.iso)}`}
                  className={`nums inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border text-sm ${
                    sp.slot === s.iso ? "border-brass-500 bg-brass-100 text-ink-900" : "border-line-200 bg-white text-ink-800 hover:bg-paper-100"
                  }`}
                >
                  {s.label}
                </a>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-800">{t(dict, "b.noSlots")}</p>
          )}
        </section>
      ) : null}

      {svc && sp.slot ? (
        <section className="rounded-2xl border border-line-200 bg-white p-6">
          <h2 className="mb-3 text-sm font-semibold text-ink-900">{t(dict, "b.step3")}</h2>
          <p className="nums mb-3 rounded-lg bg-paper-100 px-3 py-2 text-sm text-ink-900">
            {svc.name} · {sp.slot.slice(11, 16)} · {new Date(sp.slot).toLocaleDateString(il)}
          </p>
          <form action={confirmBooking} className="space-y-4">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="service_id" value={svc.id} />
            <input type="hidden" name="service_name" value={svc.name} />
            <input type="hidden" name="start_at" value={sp.slot} />
            <div>
              <label htmlFor="name" className="text-sm font-medium text-ink-900">{t(dict, "b.nameLabel")}</label>
              <input id="name" name="name" required className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900" />
            </div>
            <div>
              <label htmlFor="phone" className="text-sm font-medium text-ink-900">{t(dict, "b.phoneLabel")}</label>
              <input id="phone" name="phone" inputMode="tel" required placeholder={t(dict, "b.phonePh")} className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900" />
            </div>
            <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
              {t(dict, "b.confirm")}
            </button>
          </form>
        </section>
      ) : null}
    </main>
  );
}
