import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";
import { getMerchantCreditSummary } from "@/lib/mitra/credits";
import { requireMerchantAccess } from "@/lib/merchant-auth";
import {
  arePaymentsEnabled,
  classifyPlanChange,
  deriveEntitlement,
  getManualPaymentConfig,
  getPendingSubscription,
  isPaidPlan,
  isPlanId,
  isValidTrxId,
  normalizeTrxId,
  type PlanId,
  type SubscriptionRow,
} from "@/lib/subscription";

async function getMerchant() {
  return requireMerchantAccess("billing");
}

function billingRedirect(params: Record<string, string>): never {
  const query = new URLSearchParams(params).toString();
  redirect(`/merchant/billing${query ? `?${query}` : ""}#payment`);
}

async function submitPayment(formData: FormData) {
  "use server";
  if (!arePaymentsEnabled()) billingRedirect({ error: "payments_disabled" });
  const { supabase, merchant, role } = await getMerchant();
  if (role !== "owner") billingRedirect({ error: "owner_only" });

  const planId = String(formData.get("plan_id") || "");
  const trxId = normalizeTrxId(formData.get("trx_id"));
  const sender = String(formData.get("sender_msisdn") || "").replace(/[\s-]/g, "");
  const config = getManualPaymentConfig();
  if (!config) billingRedirect({ error: "payment_setup_pending", plan: planId });
  if (!isPlanId(planId) || !isPaidPlan(planId)) billingRedirect({ error: "invalid_plan" });
  if (!isValidTrxId(trxId)) billingRedirect({ error: "invalid_trx", plan: planId });
  if (sender && !/^01[3-9]\d{8}$/.test(sender)) {
    billingRedirect({ error: "invalid_sender", plan: planId });
  }

  const [{ data: plans }, { data: subs }] = await Promise.all([
    supabase.from("plans").select("id, price_bdt, credits, sms, max_channels"),
    supabase.from("subscriptions").select("*").eq("merchant_id", merchant.id),
  ]);
  const entitlement = deriveEntitlement(plans ?? [], (subs ?? []) as SubscriptionRow[]);
  const change = classifyPlanChange(entitlement.planId, planId);
  if (change !== "upgrade" && change !== "renew") {
    billingRedirect({ error: "plan_change_not_payable", plan: planId });
  }
  if (getPendingSubscription((subs ?? []) as SubscriptionRow[])) {
    billingRedirect({ error: "pending_exists", plan: planId });
  }

  const { error } = await supabase.rpc("submit_subscription_payment", {
    p_merchant_id: merchant.id,
    p_plan_id: planId,
    p_trx_id: trxId,
    p_payment_method: config.method.toLowerCase(),
    p_sender_msisdn: sender || null,
  });
  if (error) {
    const message = error.message.toLowerCase();
    billingRedirect({
      error: message.includes("duplicate") || message.includes("unique")
        ? "duplicate_trx"
        : message.includes("pending")
          ? "pending_exists"
          : "submit_failed",
      plan: planId,
    });
  }
  revalidatePath("/merchant/billing");
  revalidatePath("/merchant");
  billingRedirect({ success: "payment_submitted", plan: planId });
}

async function cancelPendingPayment(formData: FormData) {
  "use server";
  const { supabase, merchant, role } = await getMerchant();
  if (role !== "owner") billingRedirect({ error: "owner_only" });
  const subId = String(formData.get("sub_id") || "");
  if (!subId) billingRedirect({ error: "invalid_request" });
  const { error } = await supabase.rpc("cancel_pending_subscription", { p_merchant_id: merchant.id, p_sub: subId });
  if (error) billingRedirect({ error: "cancel_failed" });
  revalidatePath("/merchant/billing");
  billingRedirect({ success: "pending_cancelled" });
}

async function schedulePlanChange(formData: FormData) {
  "use server";
  if (!arePaymentsEnabled()) billingRedirect({ error: "payments_disabled" });
  const { supabase, merchant, role } = await getMerchant();
  if (role !== "owner") billingRedirect({ error: "owner_only" });
  const target = String(formData.get("target_plan_id") || "");
  if (!isPlanId(target)) billingRedirect({ error: "invalid_plan" });
  const { error } = await supabase.rpc("schedule_subscription_plan_change", {
    p_merchant_id: merchant.id,
    p_target_plan_id: target,
  });
  if (error) billingRedirect({ error: "schedule_failed", plan: target });
  revalidatePath("/merchant/billing");
  revalidatePath("/merchant");
  billingRedirect({ success: "plan_change_scheduled", plan: target });
}

async function verifySubscription(formData: FormData) {
  "use server";
  if (!arePaymentsEnabled()) billingRedirect({ error: "payments_disabled" });
  const subId = String(formData.get("sub_id") || "");
  const approve = formData.get("approve") === "1";
  const reason = String(formData.get("reason") || "").trim().slice(0, 500);
  if (!subId) return;
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("admin_is_admin");
  if (!isAdmin) billingRedirect({ error: "admin_only" });
  const { error } = await supabase.rpc("admin_set_verification", {
    p_sub: subId,
    p_approve: approve,
    p_reason: approve ? null : reason || null,
  });
  if (error) billingRedirect({ error: "verification_failed" });
  revalidatePath("/merchant/billing");
  revalidatePath("/merchant");
  billingRedirect({ success: approve ? "payment_approved" : "payment_rejected" });
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; error?: string; success?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const { supabase, merchant, role } = await getMerchant();
  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);
  const bn = locale === "bn";
  const copy = {
    upgrade: bn ? "আপগ্রেড করুন" : "Upgrade",
    renew: bn ? "রিনিউ করুন" : "Renew",
    downgrade: bn ? "মেয়াদ শেষে ডাউনগ্রেড" : "Downgrade at period end",
    cancel: bn ? "মেয়াদ শেষে Free-তে যান" : "Move to Free at period end",
    current: bn ? "বর্তমান প্ল্যান" : "Current plan",
    pendingTitle: bn ? "পেমেন্ট যাচাই চলছে" : "Payment verification pending",
    pendingBody: bn
      ? "আপনার বর্তমান প্ল্যানই চালু আছে। যাচাই সম্পন্ন হলে নতুন প্ল্যান সক্রিয় হবে এবং মেয়াদ অনুমোদনের দিন থেকে গণনা হবে।"
      : "Your current plan stays active. The new plan starts only after verification, and its period is counted from approval.",
    cancelPending: bn ? "এই অনুরোধ বাতিল করুন" : "Cancel this request",
    paymentsOffTitle: bn ? "পেমেন্ট ও আপগ্রেড শীঘ্রই আসছে" : "Payment and upgrade coming soon",
    paymentsOffBody: bn
      ? "এখন পেমেন্ট নেওয়া হচ্ছে না। আপনার Free প্ল্যান সম্পূর্ণ চালু আছে; Growth বা Business-এ আপগ্রেড চালু হলে এখানেই জানানো হবে। কোনো নম্বরে টাকা পাঠাবেন না।"
      : "Payments are not being accepted right now. Your Free plan remains fully active; upgrade to Growth or Business will be announced here when it opens. Do not send money to any number.",
    paymentsOffCta: bn ? "শীঘ্রই আসছে" : "Coming soon",
    planInfo: bn ? "প্ল্যানের তথ্য দেখুন" : "View plan information",
    pendingOffBody: bn
      ? "পেমেন্ট এখন বন্ধ থাকায় এই অনুরোধটি সক্রিয় হবে না। আপনার বর্তমান প্ল্যানই চালু থাকবে। চাইলে অনুরোধটি বাতিল করতে পারেন।"
      : "Payments are currently off, so this request will not activate. Your current plan stays active. You may cancel the request.",
    setupPending: bn
      ? "অনলাইন পেমেন্ট নম্বর এখনো সেট করা হয়নি। ভুল নম্বরে টাকা পাঠাবেন না; সেটআপ সম্পন্ন হলে এখানেই সঠিক নম্বর দেখা যাবে।"
      : "The payment number has not been configured yet. Do not send money to any placeholder number; the correct number will appear here once setup is complete.",
    exactAmount: bn ? "ঠিক এই পরিমাণ পাঠান" : "Send exactly",
    sender: bn ? "যে নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক)" : "Sender number (optional)",
    ownerOnly: bn
      ? "প্ল্যান পরিবর্তন ও পেমেন্ট জমা শুধু ব্যবসার মালিক করতে পারবেন।"
      : "Only the business owner can change plans or submit payment.",
    scheduled: bn ? "পরবর্তী প্ল্যান নির্ধারিত" : "Next plan scheduled",
    keepPaid: bn ? "পেইড প্ল্যান চালু রাখুন" : "Keep paid plan",
    historyStatus: {
      pending: bn ? "যাচাই চলছে" : "Verifying",
      active: bn ? "সক্রিয়" : "Active",
      scheduled: bn ? "নির্ধারিত" : "Scheduled",
      expired: bn ? "মেয়াদ শেষ" : "Expired",
      cancelled: bn ? "বাতিল" : "Cancelled",
      rejected: bn ? "প্রত্যাখ্যাত" : "Rejected",
    } as Record<string, string>,
    messages: {
      owner_only: bn ? "শুধু মালিক এই কাজটি করতে পারবেন।" : "Only the owner can do this.",
      payments_disabled: bn ? "পেমেন্ট ও আপগ্রেড এখন বন্ধ আছে।" : "Payments and upgrades are currently unavailable.",
      payment_setup_pending: bn ? "পেমেন্ট সেটআপ এখনো সম্পন্ন হয়নি।" : "Payment setup is not complete yet.",
      invalid_plan: bn ? "সঠিক প্ল্যান নির্বাচন করুন।" : "Choose a valid plan.",
      invalid_trx: bn ? "সঠিক Transaction ID দিন।" : "Enter a valid Transaction ID.",
      invalid_sender: bn ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন।" : "Enter a valid Bangladeshi mobile number.",
      plan_change_not_payable: bn ? "এই পরিবর্তনের জন্য এখন পেমেন্ট লাগবে না।" : "This change does not require payment now.",
      pending_exists: bn ? "আগের পেমেন্ট অনুরোধটি এখনো যাচাই চলছে।" : "A previous payment request is still being verified.",
      duplicate_trx: bn ? "এই Transaction ID আগেই ব্যবহার হয়েছে।" : "This Transaction ID has already been used.",
      submit_failed: bn ? "পেমেন্ট অনুরোধ জমা হয়নি। আবার চেষ্টা করুন।" : "Payment request was not submitted. Please try again.",
      cancel_failed: bn ? "অনুরোধ বাতিল করা যায়নি।" : "The request could not be cancelled.",
      schedule_failed: bn ? "প্ল্যান পরিবর্তন নির্ধারণ করা যায়নি।" : "The plan change could not be scheduled.",
      admin_only: bn ? "শুধু প্ল্যাটফর্ম অ্যাডমিন যাচাই করতে পারবেন।" : "Only a platform admin can verify payments.",
      verification_failed: bn ? "যাচাই সম্পন্ন হয়নি।" : "Verification could not be completed.",
      invalid_request: bn ? "অনুরোধটি সঠিক নয়।" : "Invalid request.",
      payment_submitted: bn ? "পেমেন্ট অনুরোধ জমা হয়েছে। যাচাই শেষে প্ল্যান সক্রিয় হবে।" : "Payment submitted. Your plan will activate after verification.",
      pending_cancelled: bn ? "পেমেন্ট অনুরোধ বাতিল হয়েছে।" : "Payment request cancelled.",
      plan_change_scheduled: bn ? "মেয়াদ শেষে প্ল্যান পরিবর্তন নির্ধারিত হয়েছে।" : "Your plan change is scheduled for period end.",
      payment_approved: bn ? "পেমেন্ট অনুমোদিত হয়েছে।" : "Payment approved.",
      payment_rejected: bn ? "পেমেন্ট অনুরোধ বাতিল করা হয়েছে।" : "Payment request rejected.",
    } as Record<string, string>,
  };

  const [{ data: plans }, { data: subs }] = await Promise.all([
    supabase.from("plans").select("id, price_bdt, credits, sms, max_channels").order("price_bdt"),
    supabase.from("subscriptions").select("*").eq("merchant_id", merchant.id).order("started_at", { ascending: false }),
  ]);
  const planRows = plans ?? [];
  const subRows = (subs ?? []) as SubscriptionRow[];
  const entitlement = deriveEntitlement(planRows, subRows);
  const currentPlanId = entitlement.planId;
  const pendingSub = getPendingSubscription(subRows);
  const requestedPlan = isPlanId(sp.plan) ? sp.plan : undefined;
  const defaultTarget: PlanId = currentPlanId === "free" ? "growth" : currentPlanId;
  const selectedPlan: PlanId = requestedPlan ?? defaultTarget;
  const selectedPlanRow = planRows.find((p) => p.id === selectedPlan);
  const selectedChange = classifyPlanChange(currentPlanId, selectedPlan);
  const paymentsEnabled = arePaymentsEnabled();
  const paymentConfig = paymentsEnabled ? getManualPaymentConfig() : null;
  const canPay =
    paymentsEnabled &&
    role === "owner" &&
    !pendingSub &&
    Boolean(paymentConfig) &&
    (selectedChange === "upgrade" || selectedChange === "renew");

  const { data: isAdmin } = paymentsEnabled
    ? await supabase.rpc("admin_is_admin")
    : { data: false };
  const { data: adminQueueData } = paymentsEnabled && isAdmin
    ? await supabase.rpc("admin_pending_list")
    : { data: null };
  const adminQueue = (adminQueueData ?? []) as Array<{
    id: string;
    merchant_name: string;
    plan_id: string;
    trx_id: string;
    amount_bdt?: number | string | null;
    payment_method?: string | null;
    sender_msisdn?: string | null;
    submitted_at?: string;
    started_at: string;
  }>;

  const creditSummary = await getMerchantCreditSummary(supabase, merchant.id);
  const planCreditAllowance = entitlement.credits || creditSummary.monthlyCap;
  const balancePercent = planCreditAllowance > 0
    ? Math.min(100, Math.round((creditSummary.balance / planCreditAllowance) * 100))
    : 0;
  const notice = sp.error ? copy.messages[sp.error] : sp.success ? copy.messages[sp.success] : null;

  const planName = (id: string) =>
    id === "free" ? t(dict, "bill.planFree") : id === "growth" ? t(dict, "bill.planGrowth") : t(dict, "bill.planBusiness");
  const ctaLabel = (id: PlanId) => {
    const change = classifyPlanChange(currentPlanId, id);
    if (change === "current") return copy.current;
    if (change === "upgrade") return `${copy.upgrade} · ${planName(id)}`;
    if (change === "renew") return copy.renew;
    if (change === "downgrade_at_period_end") return copy.downgrade;
    return copy.cancel;
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-brass-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-600">Account Billing</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">{t(dict, "bill.title")}</h1>
        <p className="text-sm text-ink-700">{t(dict, "bill.intro")}</p>
      </div>

      {notice ? (
        <div role="status" className={`rounded-2xl border p-4 text-sm ${sp.error ? "border-err-500/40 bg-err-500/10 text-err-600" : "border-ok-500/40 bg-ok-500/10 text-ok-700"}`}>
          {notice}
        </div>
      ) : null}
      {role !== "owner" ? (
        <div className="rounded-2xl border border-line-200 bg-paper-50 p-4 text-sm text-ink-700">{copy.ownerOnly}</div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-xs">
          <span className="text-xs font-semibold text-ink-600">Credits Remaining</span>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="nums font-mono text-3xl font-black text-ink-900">{creditSummary.balance.toLocaleString(il)}</span>
            <span className="text-xs text-ink-500">credits</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full border border-line-200 bg-paper-100">
            <div className="h-full rounded-full bg-brass-500" style={{ width: `${balancePercent}%` }} />
          </div>
          <p className="mt-2 flex justify-between text-[11px] text-ink-600">
            <span>7d avg: {creditSummary.forecast.dailyAvg}/day</span>
            <span className="font-semibold">{planCreditAllowance.toLocaleString(il)} plan credits/month</span>
          </p>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-xs">
          <span className="text-xs font-semibold text-ink-600">{t(dict, "bill.currentPlan")}</span>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-2xl font-bold text-ink-900">{planName(currentPlanId)}</span>
            {entitlement.isPaid ? <span className="rounded-md border border-brass-200 bg-brass-100/60 px-2 py-0.5 text-[11px] font-semibold text-brass-700">PRO</span> : null}
          </div>
          {entitlement.expiresAt ? (
            <p className="nums mt-2 text-xs text-ink-700">
              {t(dict, "bill.expiresUntil")} <strong className="text-ink-900">{new Date(entitlement.expiresAt).toLocaleDateString(il)}</strong>
              {entitlement.daysLeft !== null ? ` · ${entitlement.daysLeft} ${bn ? "দিন বাকি" : "days left"}` : ""}
            </p>
          ) : <p className="mt-2 text-xs text-ink-600">{t(dict, "bill.basicIncluded")}</p>}
          {entitlement.scheduledPlanId ? (
            <p className="mt-2 text-xs font-medium text-warn-600">{copy.scheduled}: {planName(entitlement.scheduledPlanId)}</p>
          ) : null}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-line-200 bg-white p-5 shadow-xs">
          <span className="text-xs font-semibold text-ink-600">Verification Status</span>
          {pendingSub ? (
            <div className="mt-2 rounded-xl border border-warn-500/40 bg-warn-500/10 p-2.5 text-xs text-warn-600">
              <strong>{paymentsEnabled ? copy.pendingTitle : copy.paymentsOffTitle}:</strong> {planName(pendingSub.plan_id)}
            </div>
          ) : entitlement.isPaid && entitlement.daysLeft !== null && entitlement.daysLeft <= 7 ? (
            <div className="mt-2 rounded-xl border border-warn-500/40 bg-warn-500/10 p-2.5 text-xs text-warn-600">
              {paymentsEnabled ? t(dict, "bill.renewSoon") : copy.paymentsOffBody}
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-ok-600">
              <span className="h-2 w-2 rounded-full bg-ok-500" />
              {bn ? "সব ঠিক আছে" : "All subscriptions up to date"}
            </div>
          )}
          <a href="#payment" className="mt-3 inline-flex min-h-8 items-center justify-center rounded-xl bg-ink-900 px-3 text-xs font-medium text-paper-50 hover:bg-ink-800">
            {paymentsEnabled
              ? currentPlanId === "free" ? `${copy.upgrade} →` : `${copy.renew} / ${copy.upgrade} →`
              : `${copy.planInfo} →`}
          </a>
        </div>
      </div>

      {pendingSub ? (
        <section className="rounded-2xl border border-warn-500/40 bg-warn-500/10 p-5">
          <h2 className="font-semibold text-ink-900">{paymentsEnabled ? copy.pendingTitle : copy.paymentsOffTitle}</h2>
          <p className="mt-1 text-sm text-ink-700">{paymentsEnabled ? copy.pendingBody : copy.pendingOffBody}</p>
          <p className="nums mt-2 text-sm text-ink-900">
            {planName(pendingSub.plan_id)} · {pendingSub.amount_bdt ? `৳${Number(pendingSub.amount_bdt).toLocaleString(il)} · ` : ""}
            <span className="font-mono">{pendingSub.trx_id}</span>
          </p>
          {role === "owner" && pendingSub.id ? (
            <form action={cancelPendingPayment} className="mt-4">
              <input type="hidden" name="sub_id" value={pendingSub.id} />
              <button className="min-h-9 rounded-xl border border-line-200 bg-white px-4 text-xs font-semibold text-err-600">{copy.cancelPending}</button>
            </form>
          ) : null}
        </section>
      ) : null}

      <section>
        <h2 className="mb-3 text-base font-semibold text-ink-900">{bn ? "প্ল্যান বেছে নিন" : "Available Plans"}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {planRows.filter((p) => isPlanId(p.id)).map((p) => {
            const id = p.id as PlanId;
            const isSelected = selectedPlan === id;
            const isCurrent = currentPlanId === id;
            return (
              <div key={p.id} className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${isSelected ? "border-brass-500 ring-2 ring-brass-500/80" : "border-line-200"}`}>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-ink-900">{planName(id)}</h3>
                    {isCurrent ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">{copy.current}</span> : null}
                  </div>
                  <p className="nums mt-3 text-2xl font-black text-ink-900">
                    ৳{Number(p.price_bdt).toLocaleString(il)}
                    <span className="text-xs font-normal text-ink-600"> {t(dict, "bill.perMonth")}</span>
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-ink-700">
                    <li>✓ {Number(p.credits).toLocaleString(il)} {t(dict, "bill.credits")}</li>
                    <li>✓ {Number(p.sms).toLocaleString(il)} {t(dict, "bill.smsIncluded")}</li>
                    <li>✓ {Number(p.max_channels).toLocaleString(il)} {t(dict, "bill.channels")}</li>
                  </ul>
                </div>
                {paymentsEnabled ? (
                  <a href={`/merchant/billing?plan=${id}#payment`} className={`mt-5 block rounded-xl py-2 text-center text-xs font-semibold ${isSelected ? "bg-brass-500 text-ink-900" : "border border-line-200 bg-paper-50 text-ink-900"}`}>
                    {ctaLabel(id)}
                  </a>
                ) : (
                  <span aria-disabled="true" className="mt-5 block cursor-not-allowed rounded-xl border border-line-200 bg-paper-50 py-2 text-center text-xs font-semibold text-ink-500">
                    {isCurrent ? copy.current : copy.paymentsOffCta}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {paymentsEnabled && isAdmin && adminQueue.length > 0 ? (
        <section className="rounded-2xl border border-line-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-ink-900">{t(dict, "bill.adminQueue")}</h2>
          <p className="mt-1 text-sm text-ink-800">{t(dict, "bill.adminIntro")}</p>
          <ul className="mt-4 divide-y divide-line-200">
            {adminQueue.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="text-sm">
                  <p className="font-medium text-ink-900">{q.merchant_name}</p>
                  <p className="nums text-xs text-ink-700">
                    {planName(q.plan_id)}
                    {q.amount_bdt ? ` · ৳${Number(q.amount_bdt).toLocaleString(il)}` : ""}
                    {q.payment_method ? ` · ${q.payment_method}` : ""}
                    {q.sender_msisdn ? ` · ${q.sender_msisdn}` : ""} · TrxID {q.trx_id}
                  </p>
                </div>
                <form action={verifySubscription} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="sub_id" value={q.id} />
                  <input name="reason" placeholder={bn ? "বাতিলের কারণ (ঐচ্ছিক)" : "Rejection reason (optional)"} className="min-h-9 rounded-lg border border-line-200 px-3 text-xs" />
                  <button name="approve" value="1" className="min-h-9 rounded-lg bg-ok-500 px-3 text-sm font-medium text-white">{t(dict, "bill.approve")}</button>
                  <button name="approve" value="0" className="min-h-9 rounded-lg border border-line-200 bg-white px-3 text-sm text-err-500">{t(dict, "bill.reject")}</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section id="payment" className="rounded-2xl border border-line-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-ink-900">
          {!paymentsEnabled
            ? copy.paymentsOffTitle
            : selectedChange === "downgrade_at_period_end" || selectedChange === "cancel_at_period_end"
              ? ctaLabel(selectedPlan)
              : `${ctaLabel(selectedPlan)} · ${planName(selectedPlan)}`}
        </h2>

        {!paymentsEnabled ? (
          <p className="mt-4 rounded-xl border border-line-200 bg-paper-50 p-4 text-sm text-ink-700">{copy.paymentsOffBody}</p>
        ) : selectedChange === "current" ? (
          <p className="mt-4 rounded-xl bg-paper-50 p-4 text-sm text-ink-700">
            {bn ? "আপনি Free প্ল্যানে আছেন। Growth বা Business বেছে নিলেই আপগ্রেড শুরু হবে।" : "You are on Free. Choose Growth or Business above to upgrade."}
          </p>
        ) : selectedChange === "downgrade_at_period_end" || selectedChange === "cancel_at_period_end" ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-ink-700">
              {bn
                ? `বর্তমান ${planName(currentPlanId)} প্ল্যান মেয়াদ শেষ পর্যন্ত চালু থাকবে। এরপর ${planName(selectedPlan)} প্ল্যানের জন্য পেমেন্ট যাচাই শেষে সেটি চালু হবে। এখন কোনো পেমেন্ট লাগবে না।`
                : `Your ${planName(currentPlanId)} plan stays active until period end. After that, ${planName(selectedPlan)} starts once its payment is verified. No payment is due now.`}
            </p>
            {role === "owner" ? (
              <div className="flex flex-wrap gap-2">
                <form action={schedulePlanChange}>
                  <input type="hidden" name="target_plan_id" value={selectedPlan} />
                  <button className="min-h-11 rounded-xl bg-ink-900 px-5 text-sm font-semibold text-paper-50">{ctaLabel(selectedPlan)}</button>
                </form>
                {entitlement.scheduledPlanId ? (
                  <form action={schedulePlanChange}>
                    <input type="hidden" name="target_plan_id" value={currentPlanId} />
                    <button className="min-h-11 rounded-xl border border-line-200 bg-white px-5 text-sm font-semibold text-ink-900">{copy.keepPaid}</button>
                  </form>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : pendingSub ? (
          <p className="mt-4 rounded-xl bg-paper-50 p-4 text-sm text-ink-700">{copy.pendingBody}</p>
        ) : !paymentConfig ? (
          <p className="mt-4 rounded-xl border border-warn-500/40 bg-warn-500/10 p-4 text-sm text-warn-700">{copy.setupPending}</p>
        ) : (
          <>
            <div className="mt-4 space-y-2 rounded-xl bg-paper-100 p-4 text-sm text-ink-900">
              <p>{copy.exactAmount} <strong className="nums">৳{Number(selectedPlanRow?.price_bdt ?? 0).toLocaleString(il)}</strong></p>
              <p>{bn ? "পদ্ধতি" : "Method"}: <strong>{paymentConfig.method}</strong></p>
              <p className="nums font-mono font-bold">{paymentConfig.number}</p>
              <p>{t(dict, "bill.payStep2")}</p>
            </div>
            <form action={submitPayment} className="mt-6 max-w-md space-y-4">
              <input type="hidden" name="plan_id" value={selectedPlan} />
              <div>
                <label htmlFor="sender_msisdn" className="text-sm font-medium text-ink-900">{copy.sender}</label>
                <input id="sender_msisdn" name="sender_msisdn" inputMode="tel" placeholder="01XXXXXXXXX" className="nums mt-1 w-full rounded-lg border border-line-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="trx_id" className="text-sm font-medium text-ink-900">{t(dict, "bill.trxLabel")}</label>
                <input id="trx_id" name="trx_id" required minLength={6} maxLength={32} placeholder={t(dict, "bill.trxPh")} className="nums mt-1 w-full rounded-lg border border-line-200 px-3 py-2 text-sm" />
              </div>
              <button disabled={!canPay} className="min-h-11 w-full rounded-xl bg-brass-500 font-medium text-ink-900 disabled:cursor-not-allowed disabled:opacity-50">
                {t(dict, "bill.submitTrx")}
              </button>
            </form>
          </>
        )}
      </section>

      {subRows.length > 0 ? (
        <section className="rounded-2xl border border-line-200 bg-white p-6">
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
                {subRows.map((s, index) => {
                  const future = s.started_at && new Date(s.started_at).getTime() > Date.now();
                  const status = s.status === "active" && future ? "scheduled" : s.status;
                  return (
                    <tr key={s.id ?? `${s.plan_id}-${index}`}>
                      <td className="py-3 font-medium">{planName(s.plan_id)}</td>
                      <td className="nums py-3 font-mono">{s.trx_id ?? "—"}</td>
                      <td className="nums py-3">{new Date(s.submitted_at ?? s.started_at ?? "").toLocaleDateString(il)}</td>
                      <td className="py-3">{copy.historyStatus[status] ?? status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
