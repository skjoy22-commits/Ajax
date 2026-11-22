import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-ink-900">স্টোর ও সিস্টেম সেটিংস</h1>
        <p className="text-sm text-ink-800">
          আপনার দোকানের প্রোফাইল, AI চ্যাটবট নিয়ন্ত্রণ এবং ইন্টিগ্রেশন কি।
        </p>
      </div>

      {/* মিত্র মাস্টার Pause সুইচ (Rollback Control) */}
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
                মিত্র (AI চ্যাটবট) মাস্টার সুইচ
              </h2>
            </div>
            <p className="mt-1 text-sm text-ink-800">
              {merchant.mitra_paused
                ? "মিত্র বর্তমানে সাময়িকভাবে স্থগিত (Paused) আছে। কোনো গ্রাহকের মেসেজে স্বয়ংক্রিয় উত্তর যাবে না।"
                : "মিত্র সক্রিয় আছে এবং অনুমোদিত নীতি অনুযায়ী গ্রাহকদের উত্তর দিচ্ছে।"}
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
              {merchant.mitra_paused ? "মিত্র চালু করুন" : "মিত্র পজ (Pause) করুন"}
            </button>
          </form>
        </div>
      </section>

      {/* স্টোর প্রোফাইল */}
      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-base font-semibold text-ink-900">দোকানের তথ্য</h2>
        <form action={updateStore} className="mt-4 max-w-md space-y-4">
          <div>
            <label htmlFor="name" className="text-sm font-medium text-ink-900">
              দোকানের নাম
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
            <label className="text-sm font-medium text-ink-900">স্টোর স্লাগ (ইউনিক URL)</label>
            <input
              disabled
              value={merchant.slug}
              className="nums mt-1 w-full rounded-lg border border-line-200 bg-paper-100 px-3 py-2 text-sm text-ink-700"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-ink-900">মালিকের ইমেইল</label>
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
            পরিবর্তন সংরক্ষণ করুন
          </button>
        </form>
      </section>

      {/* চ্যাটবট ইন্টিগ্রেশন কী */}
      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-base font-semibold text-ink-900">
          চ্যাটবট ইন্টিগ্রেশন কী (Merchant Key)
        </h2>
        <p className="mt-1 text-sm text-ink-800">
          চ্যাটবট ডিপার্টমেন্ট আমাদের API-তে যুক্ত হতে এই গোপন কি ব্যবহার করবে।
        </p>
        <div className="mt-4 max-w-lg">
          <code className="nums block overflow-x-auto rounded-lg bg-paper-100 p-3 font-mono text-xs text-ink-900">
            {merchant.integration_key}
          </code>
        </div>
      </section>

      {/* অন্যান্য সেটিংস লিংক */}
      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-base font-semibold text-ink-900">বুকিং ও পলিসি সেটিংস</h2>
        <p className="mt-1 text-sm text-ink-800">
          কাজের সময়সূচি, সাপ্তাহিক ছুটি, স্লটের সময় ও অগ্রিম পেমেন্ট নীতি পরিবর্তন করতে:
        </p>
        <a
          href="/merchant/booking-settings"
          className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-line-200 bg-paper-100 px-4 text-sm font-medium text-ink-900 hover:bg-white"
        >
          বুকিং সেটিংস-এ যান →
        </a>
      </section>
    </div>
  );
}
