import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function MerchantHome() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");

  const { data: services } = await supabase
    .from("services")
    .select("id, name, price_mode, price_min, duration_min, active")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: true });

  const link = `https://ajax.app/b/${merchant.slug}`;

  return (
    <div className="space-y-6">
      {/* বুকিং-লিংক */}
      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-ink-900">
          আপনার বুকিং-লিংক
        </h1>
        <p className="mt-1 text-sm text-ink-800">
          এই লিংক/QR Facebook বায়ো, WhatsApp বা দোকানের দরজায় দিন — গ্রাহক
          নিজেই সময় বুক করবে।
        </p>
        <code className="nums mt-3 block rounded-lg bg-paper-100 px-3 py-2 text-sm text-ink-900">
          {link}
        </code>
        <a
          href={`/merchant/qr?slug=${merchant.slug}`}
          className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line-200 bg-white px-3 text-sm text-ink-900 hover:bg-paper-100"
        >
          QR ডাউনলোড (PNG)
        </a>
      </section>

      {/* সার্ভিস তালিকা */}
      <section className="rounded-2xl border border-line-200 bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink-900">আপনার সার্ভিস</h2>
          <a
            href="/merchant/services"
            className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-brass-500 px-4 font-medium text-ink-900 hover:bg-brass-400"
          >
            যোগ/বদলান
          </a>
        </div>
        {services && services.length > 0 ? (
          <ul className="mt-4 divide-y divide-line-200">
            {services.map((s) => (
              <li key={s.id} className="flex items-center justify-between py-3">
                <span className="text-ink-900">{s.name}</span>
                <span className="nums text-sm text-ink-800">
                  {s.price_mode === "fixed" ? "৳" : "৳"} {Number(s.price_min)} ·{" "}
                  {s.duration_min} মিনিট
                  {!s.active && " (বন্ধ)"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-800">
            এখনো সার্ভিস নেই — "যোগ/বদলান"-এ যান।
          </p>
        )}
      </section>
    </div>
  );
}
