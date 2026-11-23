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
    .select("id, name, slug, owner_email, integration_key, mitra_paused")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

async function updateStore(formData: FormData) {
  "use server";
  const name = String(formData.get("name") || "").trim();
  if (!name) return;

  const { supabase, merchant } = await getMerchant();
  await supabase.from("merchants").update({ name }).eq("id", merchant.id);
  revalidatePath("/merchant/settings");
  revalidatePath("/merchant");
}

async function toggleMitra(formData: FormData) {
  "use server";
  const paused = formData.get("mitra_paused") === "1";
  const { supabase, merchant } = await getMerchant();

  await supabase
    .from("merchants")
    .update({ mitra_paused: paused })
    .eq("id", merchant.id);

  revalidatePath("/merchant/settings");
}

export default async function SettingsPage() {
  const { merchant } = await getMerchant();

  const locale = await getLocale();
  const dict = getDict(locale);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-ink-900">{t(dict, "set.title")}</h1>
        <p className="text-sm text-ink-800">
          {t(dict, "set.intro")}
        </p>
      </div>

      <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`h-3 w-3 rounded-full ${
                  merchant.mitra_paused ? "bg-err-500" : "bg-ok-500"
                }`}
              />
              <h2 className="text-base font-semibold text-ink-900">
                {t(dict, "set.pauseTitle")}
              </h2>
            </div>
            <p className="mt-1 text-sm text-ink-800">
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
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-xl px-4 text-sm font-medium transition ${
                merchant.mitra_paused
                  ? "bg-ok-500 text-white hover:bg-ok-500/90"
                  : "bg-err-500 text-white hover:bg-err-500/90"
              }`}
            >
              {merchant.mitra_paused ? t(dict, "set.resumeBtn") : t(dict, "set.pauseBtn")}
            </button>
          </form>
        </div>
      </section>

      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-base font-semibold text-ink-900">{t(dict, "set.storeTitle")}</h2>
        <form action={updateStore} className="mt-4 max-w-md space-y-4">
          <div>
            <label htmlFor="name" className="text-sm font-medium text-ink-900">
              {t(dict, "set.nameLabel")}
            </label>
            <input
              id="name"
              name="name"
              defaultValue={merchant.name}
              required
              className="mt-1 w-full rounded-lg border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-ink-900">{t(dict, "set.slugLabel")}</label>
            <input
              disabled
              value={merchant.slug}
              className="nums mt-1 w-full rounded-lg border border-line-200 bg-paper-100 px-3 py-2 text-sm text-ink-700"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-ink-900">{t(dict, "set.ownerLabel")}</label>
            <input
              disabled
              value={merchant.owner_email}
              className="mt-1 w-full rounded-lg border border-line-200 bg-paper-100 px-3 py-2 text-sm text-ink-700"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-brass-500 px-4 text-sm font-medium text-ink-900 hover:bg-brass-400"
          >
            {t(dict, "set.save")}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-base font-semibold text-ink-900">
          {t(dict, "set.keyTitle")}
        </h2>
        <p className="mt-1 text-sm text-ink-800">
          {t(dict, "set.keyDesc")}
        </p>
        <div className="mt-4 max-w-lg">
          <code className="nums block overflow-x-auto rounded-lg bg-paper-100 p-3 font-mono text-xs text-ink-900">
            {merchant.integration_key}
          </code>
        </div>
      </section>

      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-base font-semibold text-ink-900">{t(dict, "set.bookingTitle")}</h2>
        <p className="mt-1 text-sm text-ink-800">
          {t(dict, "set.bookingIntro")}
        </p>
        <a
          href="/merchant/booking-settings"
          className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-line-200 bg-paper-100 px-4 text-sm font-medium text-ink-900 hover:bg-white"
        >
          {t(dict, "set.goBooking")}
        </a>
      </section>
    </div>
  );
}