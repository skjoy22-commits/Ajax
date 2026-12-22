import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";
import { getIndustryLabel, getVerticalLabels } from "@/lib/vertical";
import { getBaseUrl } from "@/lib/site-url";
import { getMerchantCreditSummary } from "@/lib/mitra/credits";
import { arePaymentsEnabled, deriveEntitlement } from "@/lib/subscription";
import { CopyLinkButton } from "@/components/copy-link-button";

export default async function MerchantHome() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug, business_type, mitra_paused")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");

  // আজকের তারিখ রেঞ্জ
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();

  // সমান্তরাল ফেচ: আজকের বুকিং, ডিউ, ডিসিশন, এনকোয়ারি, সাম্প্রতিক রসিদ
  const [
    { data: todayBookings },
    { data: confirmedBookings },
    { count: waitingDecisions },
    { count: newEnquiries },
    { data: recentReceipts },
    { count: pendingNudges },
    { count: totalBookingsCount },
    { data: subscriptions },
    { data: plans },
    creditSummary,
  ] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, start_at, end_at, status, advance_due, services(name, name_en, name_bn), customers(name, phone)")
      .eq("merchant_id", merchant.id)
      .gte("start_at", startOfDay)
      .lt("start_at", endOfDay)
      .neq("status", "cancelled")
      .order("start_at", { ascending: true }),

    supabase
      .from("bookings")
      .select("advance_due")
      .eq("merchant_id", merchant.id)
      .eq("status", "confirmed"),

    supabase
      .from("ai_decisions")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .eq("status", "waiting"),

    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .eq("channel", "web_enquiry"),

    supabase
      .from("ai_receipts")
      .select("id, model, credits, action, created_at")
      .eq("merchant_id", merchant.id)
      .order("created_at", { ascending: false })
      .limit(3),

    supabase
      .from("mitra_nudges")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .eq("status", "pending"),

    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .neq("status", "cancelled"),

    supabase
      .from("subscriptions")
      .select("plan_id, status, verified, started_at, expires_at")
      .eq("merchant_id", merchant.id)
      .order("started_at", { ascending: false })
      .limit(5),

    supabase.from("plans").select("id, price_bdt, credits, sms, max_channels"),

    getMerchantCreditSummary(supabase, merchant.id),
  ]);

  const totalAdvanceDue = (confirmedBookings ?? []).reduce(
    (acc, b) => acc + Number(b.advance_due || 0),
    0
  );

  const base = await getBaseUrl();
  const bookingLink = `${base}/b/${merchant.slug}`;
  const enquiryLink = `${base}/e/${merchant.slug}`;

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);
  // Industry (vertical) profile — every label below speaks the merchant's industry
  const vl = getVerticalLabels(merchant.business_type, locale);
  const svcName = (s: { name: string; name_en?: string | null; name_bn?: string | null } | null | undefined) =>
    s ? (locale === "bn" ? s.name_bn || s.name : s.name_en || s.name) : vl.customer;

  // প্ল্যান স্টেটাস: সর্বশেষ verified সাবস্ক্রিপশন (মেয়াদ বাকি থাকলে), নাহলে free
  const paymentsEnabled = arePaymentsEnabled();
  const entitlement = deriveEntitlement(plans ?? [], subscriptions ?? []);
  const currentPlan = entitlement.planId;
  const isPremium = entitlement.isPaid;
  const planChip = isPremium
    ? `${currentPlan.charAt(0).toUpperCase() + currentPlan.slice(1)} ✓`
    : t(dict, "up.chipFree");
  type PlanRow = { id: string; price_bdt: string | number; credits: number; sms: number; max_channels: number };
  const planRows = (plans ?? []) as PlanRow[];
  const growthPlan = planRows.find((p) => p.id === "growth");
  const businessPlan = planRows.find((p) => p.id === "business");
  const fmtPrice = (p: PlanRow | undefined) =>
    p ? `৳${Number(p.price_bdt).toLocaleString(il)}/${t(dict, "up.month")}` : "";

  // আজকের পরের সিরিয়াল (সময় অনুযায়ী প্রথমটা)
  const nextBooking = (todayBookings ?? [])[0] as
    | { start_at: string; status: string; services: { name: string; name_en?: string | null; name_bn?: string | null }[] | null; customers: { name: string; phone: string }[] | null }
    | undefined;
  const nextBookingName = nextBooking
    ? (locale === "bn"
        ? nextBooking.services?.[0]?.name_bn || nextBooking.services?.[0]?.name
        : nextBooking.services?.[0]?.name_en || nextBooking.services?.[0]?.name) || vl.service
    : null;
  const nextBookingCustomer = nextBooking?.customers?.[0]?.name || vl.customer;
  const nextBookingTime = nextBooking
    ? new Date(nextBooking.start_at).toLocaleTimeString(il, { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Top Hero Banner (Obsidian Luxury Glass Banner with Brass Beacon) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#111815] via-[#16211C] to-[#111815] p-6 text-paper-50 shadow-xl border border-white/[0.08] backdrop-blur-xl">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-brass-500/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-brass-500/15 px-3 py-1 text-xs font-semibold text-brass-300 border border-brass-500/30 mb-2.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brass-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-brass-500" />
              </span>
              {merchant.mitra_paused ? t(dict, "dash.mitraPaused") : t(dict, "dash.mitraActive")}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="break-words text-xl font-black tracking-tight text-white sm:text-2xl">{merchant.name}</h1>
              <span className="inline-flex max-w-full items-center truncate rounded-full border border-brass-500/35 bg-brass-500/12 px-3 py-1 text-[11px] font-bold text-brass-200">
                {getIndustryLabel(merchant.business_type, locale)}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400 max-w-xl">
              {vl.tagline}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold border ${
                isPremium
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : "bg-white/[0.05] text-zinc-300 border-white/[0.12]"
              }`}
              title={t(dict, "up.current")}
            >
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618 2.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              {planChip}
            </span>
            <Link
              href="/merchant/services/setup"
              className="inline-flex items-center gap-1.5 rounded-xl metallic-brass-btn px-4 py-2.5 text-xs font-bold text-ink-950 transition-all shadow-sm"
            >
              <span>⚡ {t(dict, "services.setupApply") || "Quick Setup"}</span>
            </Link>
            <Link
              href="/merchant/support"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <span>{t(dict, "nav.support") || "Support"}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Premium Upgrade Banner (free users only) — one click to the payment step */}
      {!isPremium ? (
        <div className="relative overflow-hidden rounded-2xl border border-brass-500/30 bg-gradient-to-r from-brass-500/10 via-[#141B17] to-[#101512] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 rounded-full bg-brass-500/15 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex-1 min-w-0">
            <p className="text-sm font-bold text-brass-200 flex items-center gap-2">
              <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
              {t(dict, paymentsEnabled ? "up.bannerTitle" : "up.bannerTitlePaymentsOff")}
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">{t(dict, paymentsEnabled ? "up.bannerSub" : "up.bannerSubPaymentsOff")}</p>
          </div>
          <div className="relative z-10 flex items-center gap-2 shrink-0">
            <Link
              href={paymentsEnabled ? "/merchant/billing?plan=growth" : "/merchant/billing"}
              className="inline-flex items-center gap-1.5 rounded-xl metallic-brass-btn px-4 py-2 text-xs font-bold text-ink-950 transition-all shadow-sm hover:scale-[1.02]"
            >
              {t(dict, paymentsEnabled ? "up.ctaGrowth" : "up.viewPlans")}
              {growthPlan ? (
                <span className="font-mono text-[10px] bg-ink-950/20 rounded px-1.5 py-0.5">
                  {fmtPrice(growthPlan)}
                </span>
              ) : null}
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href={paymentsEnabled ? "/merchant/billing?plan=business" : "/merchant/billing"}
              className="inline-flex min-h-8 items-center rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-[11px] font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              {t(dict, "up.viewBusiness")}
            </Link>
          </div>
        </div>
      ) : null}

      {/* Unified Funnel & Mitra Credit Forecast Strip */}
      <div className="obsidian-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 border border-brass-500/20">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-zinc-400">{t(dict, "dash.enquiries")} </span>
            <strong className="nums text-white">{newEnquiries ?? 0}</strong>
          </div>
          <span className="text-zinc-600">&rarr;</span>
          <div>
            <span className="text-zinc-400">{vl.bookingPlural}: </span>
            <strong className="nums text-white">{totalBookingsCount ?? 0}</strong>
          </div>
          <span className="text-zinc-600">&rarr;</span>
          <div>
            <span className="text-zinc-400">{t(dict, "dash.nudges")} </span>
            <Link href="/merchant/decisions" className="nums font-bold text-brass-400 hover:underline">
              {pendingNudges ?? 0} {t(dict, "dash.pending")}
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-brass-500/15 border border-brass-500/30 px-2.5 py-0.5 font-mono text-[11px] text-brass-300">
            {creditSummary.balance}/{creditSummary.monthlyCap} {t(dict, "dash.creditsStrip")}
          </span>
          <span className="text-zinc-400 text-[11px]">
            {creditSummary.forecast.projectedRunoutDate
              ? `${t(dict, "dash.runout")} ${creditSummary.forecast.projectedRunoutDate}`
              : `${creditSummary.forecast.dailyAvg}${t(dict, "dash.perDay")}`}
          </span>
        </div>
      </div>

      {/* আজকের এক নজরে — summary tiles, each click-through */}
      <section aria-label={t(dict, "dash.summaryTitle")} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">{t(dict, "dash.summaryTitle")}</h2>
          <span className="text-[10px] text-zinc-500">{vl.name}</span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            href="/merchant/bookings"
            className="group rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-4 hover:border-brass-500/40 transition-colors"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-brass-300">{t(dict, "dash.nextBooking")} {vl.booking}</span>
            {nextBooking ? (
              <>
                <p className="nums mt-2 text-xl font-extrabold text-white">{nextBookingTime}</p>
                <p className="mt-0.5 text-xs text-zinc-300 truncate">{nextBookingCustomer}</p>
                <p className="text-[11px] text-zinc-500 truncate">{nextBookingName}</p>
              </>
            ) : (
              <p className="mt-2 text-sm font-semibold text-zinc-400">{t(dict, "dash.noNext")}</p>
            )}
          </Link>
          <Link
            href="/merchant/inbox"
            className="group rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-4 hover:border-cyan-500/40 transition-colors"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">{t(dict, "nav.inbox")}</span>
            <p className="nums mt-2 text-xl font-extrabold text-white">{newEnquiries ?? 0}</p>
            <p className="text-[11px] text-zinc-500">{t(dict, "nav.inboxOpen")}</p>
          </Link>
          <Link
            href="/merchant/decisions"
            className="group rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-4 hover:border-amber-500/40 transition-colors"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">{t(dict, "dash.decisionsShort")}</span>
            <p className="nums mt-2 text-xl font-extrabold text-white">{waitingDecisions ?? 0}</p>
            <p className="text-[11px] text-zinc-500">{t(dict, "dash.approveNow")}</p>
          </Link>
          <Link
            href="/merchant/invoices"
            className="group rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-4 hover:border-emerald-500/40 transition-colors"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">{t(dict, "dash.totalDue")}</span>
            <p className="nums mt-2 text-xl font-extrabold text-white">৳{totalAdvanceDue.toLocaleString(il)}</p>
            <p className="text-[11px] text-zinc-500">{t(dict, "dash.dueFromConfirmed")}</p>
          </Link>
        </div>

        {/* দ্রুত অ্যাকশন রো */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{t(dict, "dash.quickActions")}:</span>
          <CopyLinkButton text={bookingLink} label={t(dict, "dash.copyLink")} copiedLabel={t(dict, "dash.copied")} />
          <Link
            href="/merchant/qr?type=booking"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1z" />
            </svg>
            {t(dict, "dash.qrPng")}
          </Link>
          <Link
            href="/merchant/contacts/enquiry"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors"
          >
            {t(dict, "nav.enquiryForm")}
          </Link>
          <Link
            href="/merchant/services"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors"
          >
            + {vl.service}
          </Link>
          {vl.showCourses ? (
            <Link
              href="/merchant/courses"
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors"
            >
              {t(dict, "nav.courses")}
            </Link>
          ) : null}
          <Link
            href="/merchant/mitra"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-brass-500/30 bg-brass-500/10 px-3 text-xs font-semibold text-brass-300 hover:bg-brass-500/20 transition-colors"
          >
            ✨ {t(dict, "nav.mitra")}
          </Link>
        </div>
      </section>

      {/* 4 Metric Cards (Linear / Raycast Style Glass Cards) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="obsidian-card rounded-2xl p-5 group cursor-default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              {vl.todayBookings}
            </span>
            <span className="text-[10px] text-brass-300 font-semibold bg-brass-500/15 border border-brass-500/25 px-2 py-0.5 rounded-md">
              {t(dict, "common.today")}
            </span>
          </div>
          <p className="nums mt-3 break-words text-2xl font-extrabold sm:text-3xl text-white tracking-tight">
            {(todayBookings ?? []).length}
          </p>
          <Link
            href="/merchant/bookings"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brass-400 group-hover:text-brass-300 transition-colors"
          >
            <span>{t(dict, "dash.viewCalendar")}</span>
            <span>&rarr;</span>
          </Link>
        </div>

        <div className="obsidian-card rounded-2xl p-5 group cursor-default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              {t(dict, "dash.totalDue")}
            </span>
            <span className="text-[10px] text-emerald-400 font-semibold bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 rounded-md">
              {t(dict, "common.confirmed")}
            </span>
          </div>
          <p className="nums mt-3 break-words text-2xl font-extrabold sm:text-3xl text-white tracking-tight">
            ৳{totalAdvanceDue.toLocaleString(il)}
          </p>
          <span className="mt-3 block text-xs text-zinc-400">{t(dict, "dash.dueFromConfirmed")}</span>
        </div>

        <div className="obsidian-card rounded-2xl p-5 group cursor-default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              {t(dict, "dash.decisions")}
            </span>
            <span className="text-[10px] text-amber-400 font-semibold bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 rounded-md">
              Mitra AI
            </span>
          </div>
          <p className="nums mt-3 break-words text-2xl font-extrabold sm:text-3xl text-white tracking-tight">
            {waitingDecisions ?? 0}
          </p>
          <Link
            href="/merchant/decisions"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brass-400 group-hover:text-brass-300 transition-colors"
          >
            <span>{t(dict, "dash.approveNow")}</span>
            <span>&rarr;</span>
          </Link>
        </div>

        <div className="obsidian-card rounded-2xl p-5 group cursor-default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              {t(dict, "dash.newEnquiries")}
            </span>
            <span className="text-[10px] text-cyan-400 font-semibold bg-cyan-500/15 border border-cyan-500/25 px-2 py-0.5 rounded-md">
              {t(dict, "nav.inbox")}
            </span>
          </div>
          <p className="nums mt-3 break-words text-2xl font-extrabold sm:text-3xl text-white tracking-tight">
            {newEnquiries ?? 0}
          </p>
          <Link
            href="/merchant/inbox"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brass-400 group-hover:text-brass-300 transition-colors"
          >
            <span>{t(dict, "dash.openInbox")}</span>
            <span>&rarr;</span>
          </Link>
        </div>
      </div>

      {/* Booking and Enquiry Links Section */}
      <section className="obsidian-card rounded-2xl p-6">
        <h2 className="text-base font-bold text-white tracking-tight">{t(dict, "dash.linksTitle")}</h2>
        <p className="mt-1 text-xs text-zinc-400">
          {t(dict, "dash.linksIntro")}
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-[#080C0B] border border-white/[0.06] p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">{vl.bookingLink}</span>
            <code className="nums mt-1.5 block truncate text-xs font-mono font-medium text-brass-300 bg-white/[0.03] px-2.5 py-1.5 rounded-lg border border-white/[0.04]">
              {bookingLink}
            </code>
            <div className="mt-3 flex items-center gap-2">
              <a
                href="/merchant/qr?type=booking"
                className="inline-flex min-h-8 items-center rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors"
              >
                {t(dict, "dash.qrPng")}
              </a>
              <a
                href={bookingLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-8 items-center text-xs font-semibold text-brass-400 hover:text-brass-300"
              >
                {t(dict, "dash.preview")} &rarr;
              </a>
            </div>
          </div>

          <div className="rounded-xl bg-[#080C0B] border border-white/[0.06] p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">{t(dict, "dash.enquiryForm")}</span>
            <code className="nums mt-1.5 block truncate text-xs font-mono font-medium text-cyan-300 bg-white/[0.03] px-2.5 py-1.5 rounded-lg border border-white/[0.04]">
              {enquiryLink}
            </code>
            <div className="mt-3 flex items-center gap-2">
              <a
                href="/merchant/qr?type=enquiry"
                className="inline-flex min-h-8 items-center rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors"
              >
                {t(dict, "dash.enquiryQrPng")}
              </a>
              <a
                href={enquiryLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-8 items-center text-xs font-semibold text-brass-400 hover:text-brass-300"
              >
                {t(dict, "dash.preview")} &rarr;
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Today's Schedule */}
      <section className="obsidian-card rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white tracking-tight">{vl.todayBookings}</h2>
          <Link
            href="/merchant/bookings"
            className="text-xs font-semibold text-brass-400 hover:text-brass-300 transition-colors"
          >
            {t(dict, "dash.seeAll")} &rarr;
          </Link>
        </div>

        {todayBookings && todayBookings.length > 0 ? (
          <ul className="mt-4 divide-y divide-white/[0.06]">
            {todayBookings.map((b) => {
              const svc = Array.isArray(b.services) ? b.services[0] : b.services;
              const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
              const timeStr = new Date(b.start_at).toLocaleTimeString(il, {
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <li key={b.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-semibold text-sm text-white">{cust?.name ?? vl.customer}</p>
                    <p className="text-xs text-zinc-400">
                      {svcName(svc)} · <span className="nums font-mono text-zinc-300">{cust?.phone}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="nums font-mono rounded-lg bg-white/[0.05] border border-white/[0.08] px-2.5 py-1 text-xs font-semibold text-white">
                      {timeStr}
                    </span>
                    <p className="nums mt-1 text-xs text-zinc-400">
                      {t(dict, "dash.dueLabel")}{" "}
                      <span className="text-brass-400 font-semibold font-mono">৳{Number(b.advance_due).toLocaleString(il)}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-xs text-zinc-500">{vl.noBookingToday}</p>
        )}
      </section>

      {/* Recent AI Receipts / Activity */}
      {recentReceipts && recentReceipts.length > 0 ? (
        <section className="obsidian-card rounded-2xl p-6">
          <h2 className="text-base font-bold text-white tracking-tight">{t(dict, "dash.activityTitle")}</h2>
          <ul className="mt-3 divide-y divide-white/[0.06] text-xs">
            {recentReceipts.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-semibold text-zinc-200 capitalize">
                    {r.action || t(dict, "dash.chatReply")}
                  </span>
                  <span className="text-[11px] text-zinc-500 block">{t(dict, "dash.model")} {r.model}</span>
                </div>
                <div className="text-right">
                  <span className="nums font-mono text-xs font-semibold text-emerald-400">
                    -{r.credits} {t(dict, "dash.credits")}
                  </span>
                  <span className="nums block text-[10px] text-zinc-500">
                    {new Date(r.created_at).toLocaleTimeString(il)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}