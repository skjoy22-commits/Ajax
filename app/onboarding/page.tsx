import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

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
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-ink-900">
          আপনার ব্যবসা সেট করুন
        </h1>
        <p className="mt-1 text-sm text-ink-800">
          ৩টা তথ্য — তারপর বুকিং-লিংক তৈরি। পরে সব বদলানো যাবে।
        </p>
        <form action={createMerchant} className="mt-5 space-y-4">
          <div>
            <label htmlFor="name" className="text-sm font-medium text-ink-900">
              ব্যবসার নাম
            </label>
            <input
              id="name"
              name="name"
              required
              placeholder="যেমন: মিস বিউটি পার্লার"
              className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div>
            <label htmlFor="service" className="text-sm font-medium text-ink-900">
              প্রথম সার্ভিস
            </label>
            <input
              id="service"
              name="service"
              required
              placeholder="যেমন: Bridal makeup"
              className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="price" className="text-sm font-medium text-ink-900">
                দাম (৳)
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
                সময় (মিনিট)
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
          {sp.err ? <p className="text-sm text-err-500">{sp.err}</p> : null}
          <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
            তৈরি করুন
          </button>
        </form>
      </div>
    </main>
  );
}
