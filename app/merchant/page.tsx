import { requireMerchantAccess } from "@/lib/merchant-auth";
import { getLocale, intlLocale } from "@/lib/i18n";
import { getVerticalLabels, resolveIndustry } from "@/lib/vertical";
import { getBaseUrl } from "@/lib/site-url";
import { arePaymentsEnabled } from "@/lib/subscription";
import { canAccessModule } from "@/lib/rbac";
import {
  addDays, ageHours, buildTrend, compare, dhakaDateKey, dhakaDayStart,
  dhakaMonthStart, dhakaWeekday, sortAttention, type AttentionItem,
} from "@/lib/merchant-home";
import { MerchantHomeView, type HomeViewData, type ModuleGroup } from "@/components/merchant-home/home-view";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Res = { data: any; count?: number | null; error: any };
const empty: Res = { data: null, count: null, error: null };

export default async function MerchantHome() {
  const { supabase, merchant, role } = await requireMerchantAccess("home");
  const locale = await getLocale();
  const bn = locale === "bn";
  const L = (b: string, e: string) => (bn ? b : e);
  const il = intlLocale(locale);
  const industry = resolveIndustry(merchant.industry_value || merchant.business_type, locale, { metadata: merchant.metadata });
  const vl = getVerticalLabels(industry.value, locale);
  const now = new Date();
  const todayStart = dhakaDayStart(now);
  const tomorrowStart = addDays(todayStart, 1);
  const weekStart = addDays(todayStart, -6);
  const monthStart = dhakaMonthStart(now);
  const mid = merchant.id;

  const ops = canAccessModule(role, "bookings");
  const exec = role === "owner" || role === "manager";
  const finance = canAccessModule(role, "invoices");
  const ledgerAccess = canAccessModule(role, "accounting");
  const billingAccess = canAccessModule(role, "billing");
  const q = (p: PromiseLike<any> | null): Promise<Res> => (p ? Promise.resolve(p) as Promise<Res> : Promise.resolve(empty));
  const countQ = (table: string, build: (x: any) => any) =>
    q(build(supabase.from(table).select("id", { count: "exact", head: true }).eq("merchant_id", mid)));

  const [
    todayBookings, upcoming, pendingCount, upcoming7, trendBookings, trendEnquiries,
    enquiry7, enquiryPrev7, whatsapp7, customerMsgs7, threads, customersTotal, customersNew7,
    recentBookings, pipelineRows, invoiceRows, ledgerRows, accountRows, decisionsCount,
    oldestDecision, nudgesCount, supportOpen, servicesActive, servicesTotal, hoursToday,
    enquirySettings, faqAnswered, couponRows, campaignRows, smsFailed, smsPending,
    mitraUsage7, entitlementRes, pendingSub, staffCount, socialConnected, socialScheduled, socialFailed, socialExpired,
  ] = await Promise.all([
    q(ops ? supabase.from("bookings").select("id,start_at,status,advance_due,services(name,name_en,name_bn),customers(name,phone)").eq("merchant_id", mid).gte("start_at", todayStart.toISOString()).lt("start_at", tomorrowStart.toISOString()).neq("status", "cancelled").order("start_at").limit(101) : null),
    q(ops ? supabase.from("bookings").select("id,start_at,status,advance_due,services(name,name_en,name_bn),customers(name,phone)").eq("merchant_id", mid).gte("start_at", now.toISOString()).in("status", ["pending", "confirmed"]).order("start_at").limit(8) : null),
    q(ops ? countQ("bookings", (x) => x.eq("status", "pending").gte("start_at", todayStart.toISOString())) : null),
    q(ops ? countQ("bookings", (x) => x.gte("start_at", now.toISOString()).lt("start_at", addDays(now, 7).toISOString()).in("status", ["pending", "confirmed"])) : null),
    q(ops ? supabase.from("bookings").select("start_at").eq("merchant_id", mid).gte("start_at", weekStart.toISOString()).lt("start_at", tomorrowStart.toISOString()).neq("status", "cancelled").limit(501) : null),
    q(ops ? supabase.from("conversations").select("created_at").eq("merchant_id", mid).eq("channel", "web_enquiry").gte("created_at", weekStart.toISOString()).limit(501) : null),
    q(ops ? countQ("conversations", (x) => x.eq("channel", "web_enquiry").gte("created_at", addDays(now, -7).toISOString())) : null),
    q(ops ? countQ("conversations", (x) => x.eq("channel", "web_enquiry").gte("created_at", addDays(now, -14).toISOString()).lt("created_at", addDays(now, -7).toISOString())) : null),
    q(ops ? countQ("conversations", (x) => x.eq("channel", "whatsapp").gte("created_at", addDays(now, -7).toISOString())) : null),
    q(ops ? countQ("messages", (x) => x.eq("sender", "customer").gte("created_at", addDays(now, -7).toISOString())) : null),
    q(ops ? supabase.from("conversations").select("id,channel,created_at,customers(name)").eq("merchant_id", mid).order("created_at", { ascending: false }).limit(5) : null),
    q(ops ? countQ("customers", (x) => x) : null),
    q(ops ? countQ("customers", (x) => x.gte("created_at", addDays(now, -7).toISOString())) : null),
    q(ops ? supabase.from("bookings").select("customer_id,services(name,name_en,name_bn)").eq("merchant_id", mid).neq("status", "cancelled").order("start_at", { ascending: false }).limit(501) : null),
    q(exec ? supabase.from("pipeline_deals").select("stage,value_bdt,created_at").eq("merchant_id", mid).order("created_at", { ascending: false }).limit(201) : null),
    q(finance ? supabase.from("invoices").select("amount_bdt,paid_bdt,status,due_date,created_at").eq("merchant_id", mid).order("created_at", { ascending: false }).limit(201) : null),
    q(ledgerAccess ? supabase.from("ledger_entries").select("raw_amount,created_at,description").eq("merchant_id", mid).gte("created_at", monthStart.toISOString()).order("created_at", { ascending: false }).limit(501) : null),
    q(ledgerAccess ? supabase.from("financial_accounts").select("balance_bdt").eq("merchant_id", mid).limit(51) : null),
    q(exec ? countQ("ai_decisions", (x) => x.eq("status", "waiting")) : null),
    q(exec ? supabase.from("ai_decisions").select("created_at").eq("merchant_id", mid).eq("status", "waiting").order("created_at").limit(1) : null),
    q(exec ? countQ("mitra_nudges", (x) => x.eq("status", "pending")) : null),
    countQ("support_tickets", (x) => x.eq("status", "open")),
    q(ops ? countQ("services", (x) => x.eq("active", true)) : null),
    q(ops ? countQ("services", (x) => x) : null),
    q(ops ? supabase.from("booking_hours").select("start_time,end_time").eq("merchant_id", mid).eq("weekday", dhakaWeekday(now)).limit(1) : null),
    q(exec ? supabase.from("merchant_enquiry_settings").select("is_open").eq("merchant_id", mid).limit(1) : null),
    q(exec ? supabase.from("nova_faq").select("id", { count: "exact", head: true }).eq("merchant_id", mid).eq("enabled", true).neq("answer", "") : null),
    q(exec ? supabase.from("coupons").select("active,uses_count,revenue_bdt").eq("merchant_id", mid).limit(101) : null),
    q(exec ? supabase.from("marketing_campaigns").select("status,budget_bdt").eq("merchant_id", mid).limit(101) : null),
    q(ops ? countQ("sms_queue", (x) => x.eq("status", "failed")) : null),
    q(ops ? countQ("sms_queue", (x) => x.eq("status", "pending")) : null),
    q(exec || role === "accountant" ? countQ("mitra_usage", (x) => x.gte("created_at", addDays(now, -7).toISOString())) : null),
    q(billingAccess ? supabase.rpc("get_merchant_entitlement", { p_merchant_id: mid }) : null),
    q(billingAccess ? supabase.from("subscriptions").select("id,plan_id,status,expires_at").eq("merchant_id", mid).eq("status", "pending").order("started_at", { ascending: false }).limit(1) : null),
    q(role === "owner" ? supabase.from("staff_members").select("id", { count: "exact", head: true }).eq("merchant_id", mid).eq("active", true) : null),
    q(exec ? countQ("social_connections", (x) => x.eq("status", "connected")) : null),
    q(exec ? countQ("social_posts", (x) => x.eq("status", "scheduled")) : null),
    q(exec ? countQ("social_post_targets", (x) => x.eq("status", "failed")) : null),
    q(exec ? countQ("social_connections", (x) => x.eq("status", "expired")) : null),
  ]);

  const named: Array<[string, Res]> = [
    [L("বুকিং", "bookings"), todayBookings], [L("ইনবক্স", "inbox"), threads],
    ["pipeline", pipelineRows], [L("ইনভয়েস", "invoices"), invoiceRows],
    [L("লেজার", "ledger"), ledgerRows], [L("সাপোর্ট", "support"), supportOpen],
    [L("সার্ভিস", "services"), servicesActive], [L("ক্যাম্পেইন", "campaigns"), campaignRows], [L("সোশ্যাল", "social"), socialConnected],
  ];
  const errors = named.filter(([, r]) => r.error).map(([n]) => n);
  const rows = (r: Res): any[] => (Array.isArray(r.data) ? r.data : []);
  const cnt = (r: Res): number => r.count ?? 0;
  const partial = [todayBookings, trendBookings, recentBookings, pipelineRows, invoiceRows, ledgerRows, couponRows, campaignRows]
    .some((r) => rows(r).length > 200 || rows(r).length === 501 || rows(r).length === 101);

  const today = rows(todayBookings).slice(0, 100);
  const statusCount = (s: string) => today.filter((b) => b.status === s).length;
  const invoices = rows(invoiceRows).slice(0, 200);
  const outstandingRows = invoices.filter((i) => ["unpaid", "partial"].includes(i.status));
  const outstanding = outstandingRows.reduce((s, i) => s + Math.max(0, Number(i.amount_bdt) - Number(i.paid_bdt)), 0);
  const todayKey = dhakaDateKey(now);
  const overdueRows = outstandingRows.filter((i) => i.due_date && i.due_date < todayKey);
  const overdue = overdueRows.reduce((s, i) => s + Math.max(0, Number(i.amount_bdt) - Number(i.paid_bdt)), 0);
  const quotes = invoices.filter((i) => i.status === "quote");
  const ledger = rows(ledgerRows).slice(0, 500);
  const ledgerIn = ledger.filter((e) => Number(e.raw_amount) > 0).reduce((s, e) => s + Number(e.raw_amount), 0);
  const ledgerOut = Math.abs(ledger.filter((e) => Number(e.raw_amount) < 0).reduce((s, e) => s + Number(e.raw_amount), 0));
  const accounts = rows(accountRows);
  const balance = Number((merchant as any).credit_balance ?? 0);
  const cap = Number((merchant as any).monthly_credit_cap ?? 0);
  const entitlement = entitlementRes.data && typeof entitlementRes.data === "object" ? entitlementRes.data : null;
  const planId = entitlement?.plan_id ?? "free";
  const enquiryOpen = rows(enquirySettings)[0]?.is_open !== false;
  const hours = rows(hoursToday)[0];

  // Attention queue — grouped, real triggers only.
  const attention: AttentionItem[] = [];
  if (exec && cnt(decisionsCount) > 0) {
    const age = ageHours(rows(oldestDecision)[0]?.created_at, now);
    attention.push({ id: "decisions", severity: "high", count: cnt(decisionsCount),
      title: L(`Mitra-র ${cnt(decisionsCount)}টি সিদ্ধান্ত অনুমোদনের অপেক্ষায়`, `${cnt(decisionsCount)} Mitra decisions awaiting approval`),
      detail: age !== null ? L(`সবচেয়ে পুরোনোটি ${age} ঘণ্টা ধরে অপেক্ষায়। উত্তর অনুমোদন বা সম্পাদনা করুন।`, `Oldest waiting ${age}h. Approve or edit the reply.`) : L("উত্তর অনুমোদন বা সম্পাদনা করুন।", "Approve or edit the reply."),
      href: "/merchant/decisions?filter=waiting", action: L("সিদ্ধান্ত নিন", "Decide") });
  }
  if (!industry.selected && role === "owner") attention.push({ id: "industry", severity: "high",
    title: L("ইন্ডাস্ট্রি নির্বাচন করুন", "Select your industry"),
    detail: L("এই পুরোনো অ্যাকাউন্টে সাইন আপের ইন্ডাস্ট্রি সংরক্ষিত হয়নি। এখানেই এক ক্লিকে নির্বাচন করুন — হোমপেজে সেই নামটাই দেখাবে।", "This older account never stored a signup industry. Pick it right here in one tap — that name will show on your homepage."),
    href: "/merchant/settings#industry", action: L("নির্বাচন করুন", "Select") });
  if (ops && cnt(pendingCount) > 0) attention.push({ id: "pending", severity: "high", count: cnt(pendingCount),
    title: L(`${cnt(pendingCount)}টি বুকিং নিশ্চিত করা বাকি`, `${cnt(pendingCount)} bookings to confirm`),
    detail: L("আজ থেকে সামনের অনিশ্চিত বুকিং যাচাই করুন।", "Review upcoming unconfirmed bookings."),
    href: `/merchant/bookings?date=${todayKey}`, action: L("দেখুন", "Review") });
  if (finance && overdueRows.length > 0) attention.push({ id: "overdue", severity: "high", count: overdueRows.length,
    title: L(`${overdueRows.length}টি ইনভয়েসের মেয়াদ পেরিয়েছে`, `${overdueRows.length} overdue invoices`),
    detail: L(`রেকর্ড করা বাকি ৳${Math.round(overdue).toLocaleString(il)}।`, `Recorded balance ৳${Math.round(overdue).toLocaleString(il)}.`),
    href: "/merchant/invoices?tab=invoices&filter=overdue", action: L("ইনভয়েস", "Invoices") });
  if (exec && cnt(nudgesCount) > 0) attention.push({ id: "nudges", severity: "medium", count: cnt(nudgesCount),
    title: L(`${cnt(nudgesCount)}টি ফলো-আপ পরামর্শ বাকি`, `${cnt(nudgesCount)} follow-up suggestions waiting`),
    detail: L("শেষ স্ক্যানে পাওয়া পরামর্শ; অনুমোদন বা বাতিল করুন।", "From the last scan; approve or dismiss."),
    href: "/merchant/decisions", action: L("দেখুন", "Review") });
  if (cnt(supportOpen) > 0) attention.push({ id: "support", severity: "medium", count: cnt(supportOpen),
    title: L(`${cnt(supportOpen)}টি খোলা সাপোর্ট টিকিট`, `${cnt(supportOpen)} open support tickets`),
    detail: L("Ajax সাপোর্টের উত্তর বা অবস্থা দেখুন।", "Check Ajax support replies and status."),
    href: "/merchant/support?filter=open", action: L("সাপোর্ট", "Support") });
  if (ops && cnt(smsFailed) > 0) attention.push({ id: "sms", severity: "medium", count: cnt(smsFailed),
    title: L(`${cnt(smsFailed)}টি SMS পাঠানো যায়নি`, `${cnt(smsFailed)} SMS failed to send`),
    detail: L("রিমাইন্ডার পৌঁছেছে কিনা যাচাই দরকার।", "Reminder delivery needs checking."),
    href: "/merchant/bookings", action: L("বুকিং", "Bookings") });
  if (ops && !servicesActive.error && cnt(servicesActive) === 0) attention.push({ id: "services", severity: "critical",
    title: L("কোনো সক্রিয় সার্ভিস নেই", "No active services"),
    detail: L("সার্ভিস না থাকলে পাবলিক পেজ থেকে বুকিং নেওয়া যাবে না।", "Without a service, the public page cannot take bookings."),
    href: "/merchant/services", action: L("সার্ভিস যোগ করুন", "Add service") });
  if (ops && !hoursToday.error && !hours) attention.push({ id: "hours", severity: "medium",
    title: L("আজকের বুকিং সময় সেট করা নেই", "No booking hours set for today"),
    detail: L("সময় না থাকলে গ্রাহক স্লট বেছে নিতে পারবে না।", "Customers cannot choose a slot without hours."),
    href: role === "owner" ? "/merchant/booking-settings" : "/merchant/services", action: L("ঠিক করুন", "Fix") });
  if (exec && !enquiryOpen) attention.push({ id: "enquiry-closed", severity: "medium",
    title: L("এনকোয়ারি ফর্ম বন্ধ আছে", "Enquiry form is closed"),
    detail: L("নতুন এনকোয়ারি আসবে না যতক্ষণ না চালু করেন।", "No new enquiries will arrive until reopened."),
    href: "/merchant/contacts/enquiry", action: L("চালু করুন", "Reopen") });
  if (exec && merchant.mitra_paused) attention.push({ id: "mitra-paused", severity: "low",
    title: L("Mitra AI বন্ধ আছে", "Mitra AI is paused"),
    detail: L("AI উত্তর ও সিদ্ধান্ত তৈরি হচ্ছে না।", "AI replies and decisions are not being prepared."),
    href: role === "owner" ? "/merchant/settings" : "/merchant/mitra", action: L("দেখুন", "Review") });
  if ((exec || role === "accountant") && cap > 0 && balance <= Math.max(10, cap * 0.1)) attention.push({ id: "credits", severity: "medium",
    title: L("AI credits প্রায় শেষ", "AI credits running low"),
    detail: L(`বাকি ${balance}/${cap} credits।`, `${balance}/${cap} credits left.`),
    href: billingAccess ? "/merchant/billing" : "/merchant/mitra", action: L("দেখুন", "Review") });
  if (billingAccess && rows(pendingSub).length > 0) attention.push({ id: "pending-sub", severity: "low",
    title: L("সাবস্ক্রিপশন পেমেন্ট যাচাই বাকি", "Subscription payment awaiting verification"),
    detail: arePaymentsEnabled() ? L("বিলিং পেজে অবস্থা দেখুন।", "Check status on billing.") : L("পেমেন্ট বন্ধ থাকায় এটি এখন সক্রিয় হবে না।", "It will not activate while payments are off."),
    href: "/merchant/billing", action: L("বিলিং", "Billing") });

  if (exec && cnt(socialFailed) > 0) attention.push({ id: "social-failed", severity: "high", count: cnt(socialFailed),
    title: L(`${cnt(socialFailed)}টি সোশ্যাল পোস্ট ব্যর্থ হয়েছে`, `${cnt(socialFailed)} social posts failed`),
    detail: L("কারণ দেখে ঠিক করুন বা আবার চেষ্টা করুন।", "Check the reason, fix it or retry."),
    href: "/merchant/social", action: L("ক্যালেন্ডার", "Calendar") });
  if (exec && cnt(socialExpired) > 0) attention.push({ id: "social-expired", severity: "high", count: cnt(socialExpired),
    title: L(`${cnt(socialExpired)}টি সোশ্যাল সংযোগের মেয়াদ শেষ`, `${cnt(socialExpired)} social connections expired`),
    detail: L("আবার সংযুক্ত না করলে শিডিউল পোস্ট যাবে না।", "Scheduled posts will not publish until reconnected."),
    href: "/merchant/social", action: L("সংযুক্ত করুন", "Reconnect") });

  const cmp = compare(cnt(enquiry7), cnt(enquiryPrev7));
  const moneyFmt = (n: number) => `৳${Math.round(n).toLocaleString(il)}`;
  const kpis: HomeViewData["kpis"] = role === "accountant"
    ? [
        { label: L("ইনভয়েস বাকি", "Invoice balance"), value: moneyFmt(outstanding), sub: `${outstandingRows.length} ${L("টি ইনভয়েস", "invoices")}`, href: "/merchant/invoices?tab=invoices" },
        { label: L("মেয়াদ পেরিয়েছে", "Overdue"), value: moneyFmt(overdue), sub: `${overdueRows.length} ${L("টি", "invoices")}`, href: "/merchant/invoices?tab=invoices&filter=overdue", tone: overdue > 0 ? "text-amber-300" : undefined },
        { label: L("এই মাসের লেজার নেট", "Ledger net, this month"), value: moneyFmt(ledgerIn - ledgerOut), sub: L("ম্যানুয়াল রেকর্ড; লাভ নয়", "Manual records; not profit"), href: "/merchant/accounting?tab=ledger" },
        { label: "AI credits", value: `${balance}`, sub: `${L("সীমা", "cap")} ${cap}`, href: "/merchant/billing" },
      ]
    : [
        { label: L("আজকের বুকিং", "Bookings today"), value: `${today.length}`, sub: `${L("নিশ্চিত", "confirmed")} ${statusCount("confirmed")} · ${L("সম্পন্ন", "done")} ${statusCount("done")}`, href: `/merchant/bookings?date=${todayKey}` },
        { label: L("পরের ৭ দিন", "Next 7 days"), value: `${cnt(upcoming7)}`, sub: L("আসন্ন নিশ্চিত/অনিশ্চিত বুকিং", "Upcoming pending/confirmed"), href: "/merchant/bookings" },
        { label: L("এনকোয়ারি · ৭ দিন", "Enquiries · 7 days"), value: `${cnt(enquiry7)}`, sub: cmp.pct !== null ? L(`আগের ৭ দিনের তুলনায় ${cmp.delta >= 0 ? "+" : ""}${cmp.delta} (${cmp.pct}%)`, `${cmp.delta >= 0 ? "+" : ""}${cmp.delta} (${cmp.pct}%) vs previous 7 days`) : L("তুলনার জন্য আগের তথ্য যথেষ্ট নয়", "Not enough prior data to compare"), href: "/merchant/inbox" },
        exec
          ? { label: L("ইনভয়েস বাকি", "Invoice balance"), value: moneyFmt(outstanding), sub: `${outstandingRows.length} ${L("টি ইনভয়েসে রেকর্ড করা", "invoices recorded")}`, href: "/merchant/invoices?tab=invoices" }
          : { label: L("নতুন গ্রাহক · ৭ দিন", "New customers · 7 days"), value: `${cnt(customersNew7)}`, sub: `${L("মোট গ্রাহক", "total customers")} ${cnt(customersTotal)}`, href: "/merchant/contacts" },
      ];

  const svcName = (s: any) => (s ? (bn ? s.name_bn || s.name : s.name_en || s.name) : vl.service);
  const one = (v: any) => (Array.isArray(v) ? v[0] : v);
  const statusLabel = (s: string) => ({ pending: L("অনিশ্চিত", "Pending"), confirmed: L("নিশ্চিত", "Confirmed"), done: L("সম্পন্ন", "Done"), no_show: L("আসেননি", "No-show"), cancelled: L("বাতিল", "Cancelled") } as Record<string, string>)[s] ?? s;
  const schedule = ops && !upcoming.error ? rows(upcoming).map((b) => ({
    id: b.id,
    time: new Date(b.start_at).toLocaleTimeString(il, { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }),
    day: dhakaDateKey(new Date(b.start_at)) === todayKey ? L("আজ", "Today") : new Date(b.start_at).toLocaleDateString(il, { day: "numeric", month: "short", timeZone: "Asia/Dhaka" }),
    customer: one(b.customers)?.name ?? vl.customer,
    service: svcName(one(b.services)),
    status: statusLabel(b.status),
    advance: Number(b.advance_due || 0),
  })) : null;

  const pipelineStages = [
    ["stage-lead", L("নতুন লিড", "New lead")], ["stage-contacted", L("যোগাযোগ হয়েছে", "Contacted")],
    ["stage-booked", L("বুকিং/কোট", "Booked/quoted")], ["stage-won", L("সম্পন্ন", "Won")],
  ] as const;
  const pipeline = exec && !pipelineRows.error ? pipelineStages.map(([stage, label]) => {
    const rs = rows(pipelineRows).filter((r) => r.stage === stage);
    return { label, count: rs.length, value: rs.reduce((s, r) => s + Number(r.value_bdt || 0), 0), href: `/merchant/pipeline?stage=${stage}` };
  }) : null;

  const moneyRows: HomeViewData["money"] = finance && !invoiceRows.error ? [
    { label: L("ইনভয়েসে বাকি", "Invoice balance"), value: moneyFmt(outstanding), sub: `${outstandingRows.length} ${L("টি unpaid/partial", "unpaid/partial")}`, href: "/merchant/invoices?tab=invoices" },
    { label: L("মেয়াদ পেরিয়েছে", "Overdue"), value: moneyFmt(overdue), sub: `${overdueRows.length} ${L("টি", "invoices")}`, href: "/merchant/invoices?tab=invoices&filter=overdue" },
    { label: L("কোটেশন", "Quotes"), value: moneyFmt(quotes.reduce((s, i) => s + Number(i.amount_bdt || 0), 0)), sub: `${quotes.length} ${L("টি কোট", "quotes")}`, href: "/merchant/invoices?tab=quotes" },
    ...(ledgerAccess && !ledgerRows.error ? [
      { label: L("লেজারে এসেছে · এই মাস", "Ledger in · this month"), value: moneyFmt(ledgerIn), sub: L("ম্যানুয়াল রেকর্ড", "Manual records"), href: "/merchant/accounting?tab=ledger" },
      { label: L("লেজার থেকে গেছে · এই মাস", "Ledger out · this month"), value: moneyFmt(ledgerOut), sub: L("ম্যানুয়াল রেকর্ড", "Manual records"), href: "/merchant/accounting?tab=ledger" },
      { label: L("অ্যাকাউন্ট ব্যালেন্স", "Account balances"), value: accounts.length ? moneyFmt(accounts.reduce((s, a) => s + Number(a.balance_bdt || 0), 0)) : L("সেটআপ নেই", "Not set up"), sub: accounts.length ? `${accounts.length} ${L("টি অ্যাকাউন্ট", "accounts")}` : L("ব্যাংক/ক্যাশ অ্যাকাউন্ট যোগ করুন", "Add bank/cash accounts"), href: "/merchant/accounting?tab=accounts" },
    ] : []),
  ] : null;

  const recent = rows(recentBookings).slice(0, 500);
  const custCounts = new Map<string, number>();
  const svcCounts = new Map<string, number>();
  for (const b of recent) {
    if (b.customer_id) custCounts.set(b.customer_id, (custCounts.get(b.customer_id) ?? 0) + 1);
    const n = svcName(one(b.services));
    if (n) svcCounts.set(n, (svcCounts.get(n) ?? 0) + 1);
  }
  const repeatCustomers = [...custCounts.values()].filter((c) => c > 1).length;
  const topService = [...svcCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const coupons = rows(couponRows).slice(0, 100);
  const campaigns = rows(campaignRows).slice(0, 100);
  const growth: HomeViewData["growth"] = exec ? [
    { label: L("সক্রিয়/নির্ধারিত ক্যাম্পেইন", "Active/scheduled campaigns"), value: `${campaigns.filter((c) => ["active", "scheduled"].includes(c.status)).length}`, sub: `${L("মোট বাজেট রেকর্ড", "recorded budget")} ${moneyFmt(campaigns.reduce((s, c) => s + Number(c.budget_bdt || 0), 0))}`, href: "/merchant/campaigns?tab=campaigns" },
    { label: L("সক্রিয় কুপন", "Active coupons"), value: `${coupons.filter((c) => c.active).length}`, sub: `${coupons.reduce((s, c) => s + Number(c.uses_count || 0), 0)} ${L("বার ব্যবহৃত", "uses")} · ${moneyFmt(coupons.reduce((s, c) => s + Number(c.revenue_bdt || 0), 0))}`, href: "/merchant/campaigns?tab=coupons" },
    { label: L("সোশ্যাল সংযোগ", "Social connections"), value: `${cnt(socialConnected)}`, sub: cnt(socialConnected) ? L("Facebook / Instagram / LinkedIn", "Facebook / Instagram / LinkedIn") : L("এখনো কোনো অ্যাকাউন্ট সংযুক্ত নয়", "No account connected yet"), href: "/merchant/social" },
    { label: L("শিডিউল পোস্ট", "Scheduled posts"), value: `${cnt(socialScheduled)}`, sub: cnt(socialFailed) ? L(`${cnt(socialFailed)}টি ব্যর্থ — দেখুন`, `${cnt(socialFailed)} failed — review`) : L("ক্যালেন্ডারে অপেক্ষায়", "Waiting in calendar"), href: "/merchant/social" },
    { label: "Content Studio", value: L("AI খসড়া", "AI drafts"), sub: L("লেখা তৈরি করে ক্যালেন্ডারে নিন", "Create copy, then move it to calendar"), href: "/merchant/content-studio" },
    { label: "Ads Studio", value: L("সংযুক্ত নয়", "Not connected"), sub: L("বিজ্ঞাপন অ্যাকাউন্ট যুক্ত হলে ফলাফল দেখাবে", "Results after ad account connection"), href: "/merchant/ads-studio" },
    { label: L("কমেন্ট", "Comments"), value: L("সংযুক্ত নয়", "Not connected"), sub: L("Facebook/Instagram কমেন্ট এখনো আসে না", "Social comments not connected yet"), href: "/merchant/comments" },
    { label: L("মিডিয়া", "Media"), value: L("লোকাল প্রিভিউ", "Local preview"), sub: L("ক্লাউড স্টোরেজ এখনো সংযুক্ত নয়", "Cloud storage not connected yet"), href: "/merchant/media" },
    ...(vl.showCourses ? [{ label: L("কোর্স", "Courses"), value: L("সেটআপ বাকি", "Setup pending"), sub: L("কোর্স ডেটা এখনো সংরক্ষিত হয় না", "Course data is not stored yet"), href: "/merchant/courses" }] : []),
  ] : null;

  const setup: HomeViewData["setup"] = ops ? [
    { label: industry.selected ? `${L("ইন্ডাস্ট্রি", "Industry")}: ${industry.label}` : L("ইন্ডাস্ট্রি নির্বাচন করুন", "Select industry"), done: industry.selected, href: role === "owner" ? "/merchant/settings#industry" : "/merchant" },
    { label: L("সক্রিয় সার্ভিস", "Active service"), done: cnt(servicesActive) > 0, href: "/merchant/services" },
    { label: L("আজকের বুকিং সময়", "Today's booking hours"), done: !!hours, href: role === "owner" ? "/merchant/booking-settings" : "/merchant/services" },
    ...(exec ? [
      { label: L("এনকোয়ারি ফর্ম চালু", "Enquiry form open"), done: enquiryOpen, href: "/merchant/contacts/enquiry" },
      { label: L("Mitra FAQ উত্তর", "Mitra FAQ answered"), done: cnt(faqAnswered) > 0, href: "/merchant/mitra" },
      { label: L("Mitra চালু", "Mitra active"), done: !merchant.mitra_paused, href: role === "owner" ? "/merchant/settings" : "/merchant/mitra" },
    ] : []),
    { label: L("প্রথম গ্রাহক", "First customer"), done: cnt(customersTotal) > 0, href: "/merchant/contacts" },
    ...(role === "owner" ? [{ label: L("টিম সদস্য", "Team member"), done: cnt(staffCount) > 0, href: "/merchant/settings" }] : []),
  ] : null;

  const base = await getBaseUrl();
  const modules: ModuleGroup[] = [];
  if (ops) modules.push({ title: L("পরিচালনা", "Operate"), items: [
    { label: vl.bookingPlural, detail: L("আজ ও আসন্ন সূচি", "Today & upcoming"), href: "/merchant/bookings", badge: `${today.length}` },
    { label: L("ইনবক্স", "Inbox"), detail: L("এনকোয়ারি ও কথোপকথন", "Enquiries & conversations"), href: "/merchant/inbox", badge: `${cnt(enquiry7)}` },
    ...(exec ? [{ label: L("পাইপলাইন", "Pipeline"), detail: L("লিড থেকে বুকিং", "Lead to booking"), href: "/merchant/pipeline", badge: `${rows(pipelineRows).filter((r) => r.stage !== "stage-won").length}` }] : []),
    { label: vl.customerPlural, detail: L("যোগাযোগ ও ইতিহাস", "Contacts & history"), href: "/merchant/contacts", badge: `${cnt(customersTotal)}` },
    { label: vl.servicePlural, detail: L("দাম, সময় ও সক্রিয় অবস্থা", "Price, duration, active"), href: "/merchant/services", badge: `${cnt(servicesActive)}/${cnt(servicesTotal)}` },
    { label: "QR ও লিংক", detail: L("বুকিং/এনকোয়ারি শেয়ার", "Share booking/enquiry"), href: "/merchant/qr?type=booking" },
  ]});
  if (exec) modules.push({ title: L("গ্রোথ", "Grow"), items: [
    { label: L("ক্যাম্পেইন ও কুপন", "Campaigns & coupons"), detail: L("সংরক্ষিত অফার", "Stored offers"), href: "/merchant/campaigns", badge: `${campaigns.length + coupons.length}` },
    { label: L("সোশ্যাল ও ক্যালেন্ডার", "Social & Calendar"), detail: L("Facebook, Instagram, LinkedIn পোস্ট", "Facebook, Instagram, LinkedIn posts"), href: "/merchant/social", badge: `${cnt(socialConnected)}` },
    { label: "Content Studio", detail: L("AI দিয়ে ক্যাপশন লিখুন", "Write captions with AI"), href: "/merchant/content-studio" },
    { label: "Ads Studio", detail: L("অ্যাকাউন্ট সংযুক্ত নয়", "Account not connected"), href: "/merchant/ads-studio", muted: true },
    { label: L("কমেন্ট", "Comments"), detail: L("সোশ্যাল সংযোগ বাকি", "Social connection pending"), href: "/merchant/comments", muted: true },
    { label: L("মিডিয়া", "Media"), detail: L("লোকাল প্রিভিউ", "Local preview"), href: "/merchant/media", muted: true },
    ...(vl.showCourses ? [{ label: L("কোর্স", "Courses"), detail: L("ডেটা সংরক্ষণ বাকি", "Data storage pending"), href: "/merchant/courses", muted: true }] : []),
  ]});
  if (finance || billingAccess) modules.push({ title: L("টাকা", "Money"), items: [
    { label: L("ইনভয়েস ও কোট", "Invoices & quotes"), detail: L("বাকি ও মেয়াদ", "Balance & due dates"), href: "/merchant/invoices?tab=invoices", badge: moneyFmt(outstanding) },
    ...(ledgerAccess ? [{ label: L("অ্যাকাউন্টিং", "Accounting"), detail: L("ম্যানুয়াল লেজার", "Manual ledger"), href: "/merchant/accounting?tab=ledger" }] : []),
    ...(billingAccess ? [{ label: L("সাবস্ক্রিপশন", "Subscription"), detail: arePaymentsEnabled() ? L("প্ল্যান ও পেমেন্ট", "Plan & payment") : L("পেইড প্ল্যান শীঘ্রই", "Paid plans coming soon"), href: "/merchant/billing", badge: planId }] : []),
  ]});
  modules.push({ title: "AI · System", items: [
    ...(exec ? [
      { label: "Mitra AI", detail: L("জ্ঞানভাণ্ডার ও সহকারী", "Knowledge & assistant"), href: "/merchant/mitra", badge: `${balance}` },
      { label: L("AI সিদ্ধান্ত", "AI decisions"), detail: L("অনুমোদনের অপেক্ষায়", "Awaiting approval"), href: "/merchant/decisions?filter=waiting", badge: `${cnt(decisionsCount)}` },
    ] : []),
    { label: L("সাপোর্ট", "Support"), detail: L("টিকিট ও উত্তর", "Tickets & replies"), href: "/merchant/support?filter=open", badge: `${cnt(supportOpen)}` },
    ...(role === "owner" ? [
      { label: L("সেটিংস", "Settings"), detail: L("টিম, ইন্টিগ্রেশন, নিরাপত্তা", "Team, integrations, security"), href: "/merchant/settings" },
      { label: L("বুকিং সেটিংস", "Booking settings"), detail: L("সময়, অগ্রিম, বাতিল নীতি", "Hours, advance, cancellation"), href: "/merchant/booking-settings" },
    ] : []),
  ]});

  const data: HomeViewData = {
    locale: bn ? "bn" : "en",
    businessName: merchant.name,
    industry: industry.label,
    industrySelected: industry.selected,
    canEditIndustry: role === "owner",
    tagline: vl.tagline,
    roleLabel: ({ owner: L("মালিক", "Owner"), manager: "Manager", receptionist: "Receptionist", accountant: "Accountant" } as Record<string, string>)[role],
    planLabel: billingAccess ? `${planId.charAt(0).toUpperCase() + planId.slice(1)} plan` : L("ওয়ার্কস্পেস", "Workspace"),
    paymentsEnabled: arePaymentsEnabled(),
    dateLabel: now.toLocaleDateString(il, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" }),
    updatedLabel: `${L("হালনাগাদ", "Updated")} ${now.toLocaleTimeString(il, { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" })}`,
    bookingLink: `${base}/b/${merchant.slug}`,
    enquiryLink: `${base}/e/${merchant.slug}`,
    bookingLabel: vl.booking,
    bookingPlural: vl.bookingPlural,
    customerPlural: vl.customerPlural,
    servicePlural: vl.servicePlural,
    attention: sortAttention(attention),
    partial,
    errors,
    kpis,
    schedule,
    todaySummary: ops ? L(`আজ মোট ${today.length} · নিশ্চিত ${statusCount("confirmed")} · অনিশ্চিত ${statusCount("pending")} · সম্পন্ন ${statusCount("done")}`, `Today ${today.length} · confirmed ${statusCount("confirmed")} · pending ${statusCount("pending")} · done ${statusCount("done")}`) : null,
    threads: ops && !threads.error ? rows(threads).map((t) => ({
      id: t.id, customer: one(t.customers)?.name ?? vl.customer,
      channel: t.channel === "whatsapp" ? "WhatsApp" : L("এনকোয়ারি", "Enquiry"),
      when: new Date(t.created_at).toLocaleDateString(il, { day: "numeric", month: "short", timeZone: "Asia/Dhaka" }),
    })) : null,
    demand: ops ? [
      { label: L("ওয়েব এনকোয়ারি · ৭ দিন", "Web enquiries · 7d"), value: `${cnt(enquiry7)}`, href: "/merchant/inbox" },
      { label: "WhatsApp · ৭ দিন", value: `${cnt(whatsapp7)}`, href: "/merchant/inbox" },
      { label: L("গ্রাহকের মেসেজ · ৭ দিন", "Customer messages · 7d"), value: `${cnt(customerMsgs7)}`, href: "/merchant/inbox" },
      { label: L("SMS অপেক্ষায় / ব্যর্থ", "SMS pending / failed"), value: `${cnt(smsPending)} / ${cnt(smsFailed)}`, href: "/merchant/bookings" },
    ] : null,
    pipeline,
    money: moneyRows,
    customers: ops ? [
      { label: L("মোট গ্রাহক", "Total customers"), value: `${cnt(customersTotal)}`, href: "/merchant/contacts" },
      { label: L("নতুন · ৭ দিন", "New · 7 days"), value: `${cnt(customersNew7)}`, href: "/merchant/contacts" },
      { label: L("ফিরে আসা গ্রাহক (সাম্প্রতিক বুকিংয়ে)", "Repeat customers (recent bookings)"), value: `${repeatCustomers}`, href: "/merchant/contacts" },
      { label: L("সক্রিয় সার্ভিস", "Active services"), value: `${cnt(servicesActive)}/${cnt(servicesTotal)}`, href: "/merchant/services" },
    ] : null,
    topService: ops ? topService : null,
    mitra: exec ? { balance, cap, used7d: cnt(mitraUsage7), paused: !!merchant.mitra_paused, faqAnswered: cnt(faqAnswered) } : null,
    subscription: billingAccess ? {
      plan: planId.charAt(0).toUpperCase() + planId.slice(1),
      expires: entitlement?.expires_at ? new Date(entitlement.expires_at).toLocaleDateString(il, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) : null,
      pending: rows(pendingSub).length > 0,
    } : null,
    growth,
    setup,
    supportOpen: cnt(supportOpen),
    trend: ops && !trendBookings.error && !trendEnquiries.error
      ? buildTrend(rows(trendBookings).map((r) => r.start_at), rows(trendEnquiries).map((r) => r.created_at), now)
      : null,
    modules,
    quickActions: role === "accountant"
      ? [
          { label: L("ইনভয়েস দেখুন", "View invoices"), href: "/merchant/invoices?tab=invoices", primary: true },
          { label: L("লেজার", "Ledger"), href: "/merchant/accounting?tab=ledger" },
          { label: L("সাপোর্ট", "Support"), href: "/merchant/support?filter=open" },
        ]
      : [
          { label: L("বুকিং দেখুন", "View bookings"), href: "/merchant/bookings", primary: true },
          { label: L("ইনবক্স", "Inbox"), href: "/merchant/inbox" },
          ...(exec ? [{ label: L("পাইপলাইন", "Pipeline"), href: "/merchant/pipeline" }] : []),
          { label: `+ ${vl.service}`, href: "/merchant/services" },
        ],
  };

  return <MerchantHomeView {...data} />;
}
