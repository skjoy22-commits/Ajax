import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getDict, t } from "@/lib/i18n";

async function createMerchant(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const name = String(formData.get("name") || "").trim();
  const service = String(formData.get("service") || "").trim();
  const price = Number(formData.get("price") || 0);
  const duration = Number(formData.get("duration") || 60);
  if (!name || !service || price <= 0) redirect("/onboarding?err=missing");

  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || `store-${Date.now()}`;

  const { data: merch, error: mErr } = await supabase
    .from("merchants")
    .insert({ owner_email: user.email.toLowerCase(), name, slug })
    .select("id")
    .single();
  if (mErr) redirect(`/onboarding?err=${encodeURIComponent(mErr.message)}`);

  const { error: sErr } = await supabase.from("services").insert({
    merchant_id: merch!.id,
    name: service,
    price_mode: "fixed",
    price_min: price,
    duration_min: duration,
  });
  if (sErr) redirect(`/onboarding?err=${encodeURIComponent(sErr.message)}`);

  const { error: hErr } = await supabase.from("booking_hours").insert(
    [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
      merchant_id: merch!.id,
      weekday,
      start_time: "10:00",
      end_time: "20:00",
    }))
  );
  if (hErr) redirect(`/onboarding?err=${encodeURIComponent(hErr.message)}`);

  revalidatePath("/merchant");
  redirect("/merchant");
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = getDict(locale);
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-ink-900">
          {t(dict, "ob.title")}
        </h1>
        <p className="mt-1 text-sm text-ink-800">
          {t(dict, "ob.intro")}
        </p>
        <form action={createMerchant} className="mt-5 space-y-4">
          <div>
            <label htmlFor="name" className="text-sm font-medium text-ink-900">
              {t(dict, "ob.nameLabel")}
            </label>
            <input
              id="name"
              name="name"
              required
              placeholder={t(dict, "ob.namePh")}
              className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div>
            <label htmlFor="service" className="text-sm font-medium text-ink-900">
              {t(dict, "ob.serviceLabel")}
            </label>
            <input
              id="service"
              name="service"
              required
              placeholder={t(dict, "ob.servicePh")}
              className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="price" className="text-sm font-medium text-ink-900">
                {t(dict, "ob.priceLabel")}
              </label>
              <input
                id="price"
                name="price"
                type="number"
                min="1"
                required
                defaultValue="1500"
                className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
            </div>
            <div className="flex-1">
              <label htmlFor="duration" className="text-sm font-medium text-ink-900">
                {t(dict, "ob.durationLabel")}
              </label>
              <input
                id="duration"
                name="duration"
                type="number"
                min="15"
                step="15"
                defaultValue="60"
                className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
            </div>
          </div>
          {sp.err ? <p className="text-sm text-err-500">{sp.err === "missing" ? t(dict, "ob.errMissing") : sp.err}</p> : null}
          <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
            {t(dict, "ob.create")}
          </button>
        </form>
      </div>
    </main>
  );
}