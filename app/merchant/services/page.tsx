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
    .select("id")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-ink-900">{t(dict, "svc.addTitle")}</h1>
        <form action={addService} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="name" className="text-sm font-medium text-ink-900">
              {t(dict, "svc.nameLabel")}
            </label>
            <input
              id="name"
              name="name"
              required
              placeholder={t(dict, "svc.namePh")}
              className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div>
            <label htmlFor="price_mode" className="text-sm font-medium text-ink-900">
              {t(dict, "svc.priceMode")}
            </label>
            <select
              id="price_mode"
              name="price_mode"
              className="min-h-11 mt-1 w-full rounded-lg border border-line-200 bg-white px-3 text-ink-900"
            >
              <option value="fixed">{t(dict, "svc.modeFixed")}</option>
              <option value="starts">{t(dict, "svc.modeStarts")}</option>
              <option value="range">{t(dict, "svc.modeRange")}</option>
              <option value="quote">{t(dict, "svc.modeQuote")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="duration_min" className="text-sm font-medium text-ink-900">
              {t(dict, "svc.durationLabel")}
            </label>
            <input
              id="duration_min"
              name="duration_min"
              type="number"
              min="15"
              step="15"
              defaultValue="60"
              className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div>
            <label htmlFor="price_min" className="text-sm font-medium text-ink-900">
              {t(dict, "svc.priceLabel")}
            </label>
            <input
              id="price_min"
              name="price_min"
              type="number"
              min="0"
              className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div>
            <label htmlFor="price_max" className="text-sm font-medium text-ink-900">
              {t(dict, "svc.priceMaxLabel")}
            </label>
            <input
              id="price_max"
              name="price_max"
              type="number"
              min="0"
              className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div className="sm:col-span-2">
            <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400 sm:w-auto sm:px-6">
              {t(dict, "svc.add")}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-ink-900">{t(dict, "svc.listTitle")}</h2>
        {services && services.length > 0 ? (
          <ul className="mt-3 divide-y divide-line-200">
            {services.map((s) => (
              <li key={s.id} className="flex items-center justify-between py-3">
                <span className="text-ink-900">
                  {s.name}{" "}
                  <span className="nums text-sm text-ink-800">
                    ({s.price_mode} · {Number(s.price_min)}৳ · {s.duration_min}m)
                  </span>
                </span>
                <form action={toggleService}>
                  <input type="hidden" name="id" value={s.id} />
                  <input
                    type="hidden"
                    name="active"
                    value={s.active ? "0" : "1"}
                  />
                  <button className="min-h-11 cursor-pointer rounded-lg border border-line-200 bg-white px-3 text-sm text-ink-900 hover:bg-paper-100">
                    {s.active ? t(dict, "svc.deactivate") : t(dict, "svc.activate")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-800">{t(dict, "svc.empty")}</p>
        )}
      </section>
    </div>
  );
}