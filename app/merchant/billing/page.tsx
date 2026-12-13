import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";
import { getMerchantCreditSummary } from "@/lib/mitra/credits";
import { requireMerchantAccess } from "@/lib/merchant-auth";

async function getMerchant() {
  return requireMerchantAccess("billing");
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

async function verifySubscription(formData: FormData) {
  "use server";
  const subId = String(formData.get("sub_id") || "");
  const approve = formData.get("approve") === "1";
  if (!subId) return;
  const supabase = await createClient();
  await supabase.rpc("admin_set_verification", {
    p_sub: subId,
    p_approve: approve,
  });
  revalidatePath("/merchant/billing");
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  await connection();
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

  // অ্যাডমিন যাচাই-কিউ (app_config.admin_email-গেটেড RPC)
  const { data: isAdmin } = await supabase.rpc("admin_is_admin");
  const { data: adminQueueData } = isAdmin
    ? await supabase.rpc("admin_pending_list")
    : { data: null };
  const adminQueue = (adminQueueData ?? []) as Array<{
    id: string;
    merchant_name: string;
    plan_id: string;
    trx_id: string;
    started_at: string;
  }>;

  // মেয়াদ ৭ দিনের মধ্যে শেষ হলে রিনিউ-নোটিশ
   
  const daysLeft = currentSub
    // eslint-disable-next-line react-hooks/purity -- RSC: মেয়াদ-হিসাবে "এখন" দরকার (request-time)
    ? Math.ceil((new Date(currentSub.expires_at).getTime() - Date.now()) / 86_400_000)
    : null;

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);

  const creditSummary = await getMerchantCreditSummary(supabase, merchant.id);
  const totalCredits = creditSummary.monthlyCap || 1000;
  const remainingCredits = creditSummary.balance;
  const usedCredits = Math.max(0, totalCredits - remainingCredits);
  const usagePercent = totalCredits > 0 ? Math.min(100, Math.round((usedCredits / totalCredits) * 100)) : 0;

  return (
    <div className="max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-brass-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-600">Account Billing</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">{t(dict, "bill.title")}</h1>
        <p className="text-sm text-ink-700">{t(dict, "bill.intro")}</p>
      </div>

      {/* Dakio Top Stat Strip: Credits & Current Plan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Credits Remaining Card */}
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-xs transition hover:border-line-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-600">Credits Remaining</span>
            <span className="rounded-full bg-ok-50 px-2 py-0.5 text-[10px] font-semibold text-ok-700 border border-ok-200">
              Active
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-ink-900 font-mono nums">{remainingCredits.toLocaleString(il)}</span>
            <span className="text-xs text-ink-500">/ {totalCredits.toLocaleString(il)}</span>
          </div>
          <div className="mt-3 w-full bg-paper-100 rounded-full h-2 overflow-hidden border border-line-200">
            <div
              className="bg-brass-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.max(usagePercent, 8)}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-ink-600 flex justify-between">
            <span>
              7d avg: {creditSummary.forecast.dailyAvg}/day
              {creditSummary.forecast.projectedRunoutDate
                ? ` · Runout: ${creditSummary.forecast.projectedRunoutDate}`
                : ""}
            </span>
            <span className="font-semibold">{usagePercent}% used</span>
          </p>
        </div>

        {/* Current Tier Card */}
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-xs transition hover:border-line-300">
          <span className="text-xs font-semibold text-ink-600">{t(dict, "bill.currentPlan")}</span>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-2xl font-bold capitalize text-ink-900">
              {currentSub ? currentSub.plan_id : t(dict, "bill.freeTier")}
            </span>
            <span className="rounded-md bg-brass-100/60 px-2 py-0.5 text-[11px] font-semibold text-brass-700 border border-brass-200">
              PRO
            </span>
          </div>
          {currentSub ? (
            <p className="nums mt-2 text-xs text-ink-700">
              {t(dict, "bill.expiresUntil")}{" "}
              <strong className="text-ink-900">{new Date(currentSub.expires_at).toLocaleDateString(il)}</strong>
            </p>
          ) : (
            <p className="mt-2 text-xs text-ink-600">{t(dict, "bill.basicIncluded")}</p>
          )}
        </div>

        {/* Status / Alert Card */}
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-xs transition hover:border-line-300 flex flex-col justify-between">
          <span className="text-xs font-semibold text-ink-600">Verification Status</span>
          {pendingSub ? (
            <div className="mt-2 rounded-xl border border-warn-500/40 bg-warn-500/10 p-2.5 text-xs text-warn-600">
              {t(dict, "bill.pendingNote1")} <strong className="font-mono">{pendingSub.trx_id}</strong>{" "}
              {t(dict, "bill.pendingNote2")}
            </div>
          ) : currentSub && daysLeft !== null && daysLeft <= 7 ? (
            <div className="mt-2 rounded-xl border border-warn-500/40 bg-warn-500/10 p-2.5 text-xs text-warn-600">
              {t(dict, "bill.renewSoon")}{" "}
              <a href="#payment" className="font-semibold underline">
                {t(dict, "bill.renew")}
              </a>
            </div>
          ) : (
            <div className="mt-2 text-xs text-ok-600 flex items-center gap-1.5 font-medium">
              <span className="h-2 w-2 rounded-full bg-ok-500" />
              All subscriptions up to date
            </div>
          )}
          <a
            href="#payment"
            className="mt-3 inline-flex min-h-8 items-center justify-center rounded-xl bg-ink-900 text-paper-50 px-3 text-xs font-medium hover:bg-ink-800 transition"
          >
            Upgrade / Top up credits &rarr;
          </a>
        </div>
      </div>

      {/* Plan comparison grid */}
      <div>
        <h2 className="text-base font-semibold text-ink-900 mb-3">Available Plans</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {(plans ?? []).map((p) => {
            const isSelected = selectedPlan === p.id;
            return (
              <div
                key={p.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition-all shadow-xs ${
                  isSelected
                    ? "border-brass-500 bg-white ring-2 ring-brass-500/80"
                    : "border-line-200 bg-white hover:border-line-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold capitalize text-ink-900">
                      {p.id === "free"
                        ? t(dict, "bill.planFree")
                        : p.id === "growth"
                        ? t(dict, "bill.planGrowth")
                        : t(dict, "bill.planBusiness")}
                    </h3>
                    {isSelected && (
                      <span className="rounded-full bg-brass-100 px-2 py-0.5 text-[10px] font-semibold text-brass-800">
                        Selected
                      </span>
                    )}
                  </div>
                  <p className="nums mt-3 text-2xl font-black text-ink-900">
                    ৳{Number(p.price_bdt).toLocaleString(il)}
                    <span className="text-xs font-normal text-ink-600"> {t(dict, "bill.perMonth")}</span>
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-ink-700">
                    <li className="flex items-center gap-2">
                      <span className="text-ok-600 font-bold">✓</span> {p.credits.toLocaleString(il)} {t(dict, "bill.credits")}
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-ok-600 font-bold">✓</span> {p.sms} {t(dict, "bill.smsIncluded")}
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-ok-600 font-bold">✓</span> {p.max_channels} {t(dict, "bill.channels")}
                    </li>
                  </ul>
                </div>

                <a
                  href={`/merchant/billing?plan=${p.id}#payment`}
                  className={`mt-5 block rounded-xl py-2 text-center text-xs font-semibold transition ${
                    isSelected
                      ? "bg-brass-500 text-ink-900 hover:bg-brass-400"
                      : "border border-line-200 bg-paper-50 text-ink-900 hover:bg-white"
                  }`}
                >
                  {isSelected ? t(dict, "bill.selected") : t(dict, "bill.choose")}
                </a>
              </div>
            );
          })}
        </div>
      </div>

      {/* অ্যাডমিন যাচাই-কিউ (শুধু admin_email-মালিক দেখবে) */}
      {isAdmin && adminQueue && adminQueue.length > 0 ? (
        <div className="rounded-2xl border border-line-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-ink-900">{t(dict, "bill.adminQueue")}</h2>
          <p className="mt-1 text-sm text-ink-800">{t(dict, "bill.adminIntro")}</p>
          <ul className="mt-4 divide-y divide-line-200">
            {adminQueue.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="text-sm">
                  <p className="font-medium text-ink-900">{q.merchant_name}</p>
                  <p className="nums text-xs text-ink-700">
                    {q.plan_id} · TrxID {q.trx_id}
                  </p>
                </div>
                <form action={verifySubscription} className="flex items-center gap-2">
                  <input type="hidden" name="sub_id" value={q.id} />
                  <button
                    type="submit"
                    name="approve"
                    value="1"
                    className="inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-ok-500 px-3 text-sm font-medium text-white hover:opacity-90"
                  >
                    {t(dict, "bill.approve")}
                  </button>
                  <button
                    type="submit"
                    name="approve"
                    value="0"
                    className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-line-200 bg-white px-3 text-sm text-err-500 hover:bg-paper-100"
                  >
                    {t(dict, "bill.reject")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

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