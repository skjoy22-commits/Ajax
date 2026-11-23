import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

async function submitPayment(formData: FormData) {
  "use server";
  const planId = String(formData.get("plan_id") || "growth");
  const trxId = String(formData.get("trx_id") || "").trim().toUpperCase();
  if (!trxId) return;

  const { supabase, merchant } = await getMerchant();

  const now = new Date();
  const expires = new Date();
  expires.setDate(expires.getDate() + 30);

  await supabase.from("subscriptions").insert({
    merchant_id: merchant.id,
    plan_id: planId,
    status: "pending",
    trx_id: trxId,
    verified: false,
    started_at: now.toISOString(),
    expires_at: expires.toISOString(),
  });

  revalidatePath("/merchant/billing");
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, merchant } = await getMerchant();

  const { data: plans } = await supabase
    .from("plans")
    .select("*")
    .order("price_bdt", { ascending: true });

  const { data: subs } = await supabase
    .from("subscriptions")
    .select("id, plan_id, status, trx_id, verified, started_at, expires_at")
    .eq("merchant_id", merchant.id)
    .order("started_at", { ascending: false });

  const currentSub = subs?.find((s) => s.status === "active" && s.verified) ?? null;
  const pendingSub = subs?.find((s) => s.status === "pending") ?? null;
  const selectedPlan = sp.plan || "growth";

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-ink-900">{t(dict, "bill.title")}</h1>
        <p className="text-sm text-ink-800">
          {t(dict, "bill.intro")}
        </p>
      </div>

      {/* বর্তমান স্ট্যাটাস */}
      <div className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-700">
              {t(dict, "bill.currentPlan")}
            </span>
            <h2 className="text-lg font-bold capitalize text-ink-900">
              {currentSub ? currentSub.plan_id : t(dict, "bill.freeTier")}
            </h2>
            {currentSub ? (
              <p className="nums text-xs text-ink-700">
                {t(dict, "bill.expiresUntil")}{" "}
                {new Date(currentSub.expires_at).toLocaleDateString(il)}
              </p>
            ) : (
              <p className="text-xs text-ink-700">{t(dict, "bill.basicIncluded")}</p>
            )}
          </div>
          {pendingSub ? (
            <div className="rounded-xl border border-warn-500/40 bg-warn-500/10 px-4 py-2 text-sm text-warn-500">
              {t(dict, "bill.pendingNote1")} <strong>{pendingSub.trx_id}</strong>{" "}
              {t(dict, "bill.pendingNote2")}
            </div>
          ) : null}
        </div>
      </div>

      {/* প্ল্যান তালিকা */}
      <div className="grid gap-6 md:grid-cols-3">
        {(plans ?? []).map((p) => {
          const isSelected = selectedPlan === p.id;
          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 ${
                isSelected
                  ? "border-brass-500 bg-white ring-2 ring-brass-500"
                  : "border-line-200 bg-white"
              }`}
            >
              <div>
                <h3 className="text-lg font-bold capitalize text-ink-900">
                  {p.id === "free"
                    ? t(dict, "bill.planFree")
                    : p.id === "growth"
                    ? t(dict, "bill.planGrowth")
                    : t(dict, "bill.planBusiness")}
                </h3>
                <p className="nums mt-2 text-2xl font-black text-ink-900">
                  ৳{Number(p.price_bdt).toLocaleString(il)}
                  <span className="text-sm font-normal text-ink-700"> {t(dict, "bill.perMonth")}</span>
                </p>
                <ul className="mt-4 space-y-2 text-sm text-ink-800">
                  <li className="flex items-center gap-2">
                    <span className="text-ok-600">✓</span> {p.credits.toLocaleString(il)} {t(dict, "bill.credits")}
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-ok-600">✓</span> {p.sms}
                    {t(dict, "bill.smsIncluded")}
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-ok-600">✓</span> {p.max_channels}
                    {t(dict, "bill.channels")}
                  </li>
                </ul>
              </div>

              <a
                href={`/merchant/billing?plan=${p.id}#payment`}
                className={`mt-6 block rounded-xl py-2.5 text-center text-sm font-medium transition ${
                  isSelected
                    ? "bg-brass-500 text-ink-900 hover:bg-brass-400"
                    : "border border-line-200 bg-paper-100 text-ink-900 hover:bg-white"
                }`}
              >
                {isSelected ? t(dict, "bill.selected") : t(dict, "bill.choose")}
              </a>
            </div>
          );
        })}
      </div>

      {/* পেমেন্ট ও TrxID জমা ফর্ম */}
      <div id="payment" className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-ink-900">{t(dict, "bill.payTitle")}</h2>
        <div className="mt-4 space-y-3 rounded-xl bg-paper-100 p-4 text-sm text-ink-900">
          <p>
            {t(dict, "bill.payStep1")}
          </p>
          <p className="nums font-mono font-bold text-ink-900">
            {t(dict, "bill.merchantNumber")}
          </p>
          <p>
            {t(dict, "bill.payStep2")}
          </p>
        </div>

        <form action={submitPayment} className="mt-6 max-w-md space-y-4">
          <input type="hidden" name="plan_id" value={selectedPlan} />
          <div>
            <label htmlFor="plan-display" className="text-sm font-medium text-ink-900">{t(dict, "bill.selectedPlan")}</label>
            <input
              id="plan-display"
              type="text"
              disabled
              value={selectedPlan.toUpperCase()}
              className="mt-1 w-full rounded-lg border border-line-200 bg-paper-100 px-3 py-2 text-sm font-semibold text-ink-900"
            />
          </div>
          <div>
            <label htmlFor="trx_id" className="text-sm font-medium text-ink-900">
              {t(dict, "bill.trxLabel")}
            </label>
            <input
              id="trx_id"
              name="trx_id"
              required
              placeholder={t(dict, "bill.trxPh")}
              className="nums mt-1 w-full rounded-lg border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400"
          >
            {t(dict, "bill.submitTrx")}
          </button>
        </form>
      </div>

      {/* ট্রানজ্যাকশন হিস্ট্রি */}
      {subs && subs.length > 0 ? (
        <div className="rounded-2xl border border-line-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-ink-900">{t(dict, "bill.history")}</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line-200 text-xs font-semibold uppercase text-ink-700">
                <tr>
                  <th className="py-2">{t(dict, "bill.thPlan")}</th>
                  <th className="py-2">{t(dict, "bill.thTrx")}</th>
                  <th className="py-2">{t(dict, "bill.thDate")}</th>
                  <th className="py-2">{t(dict, "bill.thStatus")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-200 text-ink-900">
                {subs.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 font-medium capitalize">{s.plan_id}</td>
                    <td className="nums font-mono py-3">{s.trx_id ?? "—"}</td>
                    <td className="nums py-3">{new Date(s.started_at).toLocaleDateString(il)}</td>
                    <td className="py-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                          s.verified && s.status === "active"
                            ? "bg-ok-500/10 text-ok-600"
                            : s.status === "pending"
                            ? "bg-warn-500/10 text-warn-500"
                            : "bg-err-500/10 text-err-500"
                        }`}
                      >
                        {s.verified && s.status === "active"
                          ? t(dict, "bill.verified")
                          : s.status === "pending"
                          ? t(dict, "bill.verifying")
                          : t(dict, "bill.expired")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}