import Link from "next/link";
import { CopyLinkButton } from "@/components/copy-link-button";
import { IndustryPicker } from "@/components/merchant-home/industry-picker";
import type { AttentionItem, TrendPoint } from "@/lib/merchant-home";

export interface ScheduleRow { id: string; time: string; day: string; customer: string; service: string; status: string; advance: number }
export interface ThreadRow { id: string; customer: string; channel: string; when: string }
export interface ModuleItem { label: string; detail: string; href: string; badge?: string; muted?: boolean }
export interface ModuleGroup { title: string; items: ModuleItem[] }

export interface HomeViewData {
  locale: "bn" | "en";
  businessName: string;
  industry: string;
  industrySelected: boolean;
  canEditIndustry: boolean;
  tagline: string;
  roleLabel: string;
  planLabel: string;
  paymentsEnabled: boolean;
  dateLabel: string;
  updatedLabel: string;
  bookingLink: string;
  enquiryLink: string;
  bookingLabel: string;
  bookingPlural: string;
  customerPlural: string;
  servicePlural: string;
  attention: AttentionItem[];
  partial: boolean;
  errors: string[];
  kpis: Array<{ label: string; value: string; sub: string; href: string; tone?: string }>;
  schedule: ScheduleRow[] | null;
  todaySummary: string | null;
  threads: ThreadRow[] | null;
  demand: Array<{ label: string; value: string; href: string }> | null;
  pipeline: Array<{ label: string; count: number; value: number; href: string }> | null;
  money: Array<{ label: string; value: string; sub: string; href: string }> | null;
  customers: Array<{ label: string; value: string; href: string }> | null;
  topService: string | null;
  mitra: { balance: number; cap: number; used7d: number; paused: boolean; faqAnswered: number } | null;
  subscription: { plan: string; expires: string | null; pending: boolean } | null;
  growth: Array<{ label: string; value: string; sub: string; href: string }> | null;
  setup: Array<{ label: string; done: boolean; href: string }> | null;
  supportOpen: number | null;
  trend: TrendPoint[] | null;
  modules: ModuleGroup[];
  quickActions: Array<{ label: string; href: string; primary?: boolean }>;
}

const card = "rounded-2xl border border-white/[0.08] bg-[#101613]/95 p-4 sm:p-5 shadow-[0_18px_50px_rgba(0,0,0,0.22)]";
const rowLink = "flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/70";

function SectionHead({ title, sub, href, action }: { title: string; sub?: string; href?: string; action?: string }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-extrabold tracking-tight text-white">{title}</h2>
        {sub ? <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">{sub}</p> : null}
      </div>
      {href && action ? (
        <Link href={href} className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-xs font-bold text-brass-300 hover:text-brass-200">
          {action} →
        </Link>
      ) : null}
    </div>
  );
}

function StatRows({ rows }: { rows: Array<{ label: string; value: string; href: string }> }) {
  return (
    <div className="-mx-1 divide-y divide-white/[0.05]">
      {rows.map((r) => (
        <Link key={r.label} href={r.href} className={rowLink}>
          <span className="min-w-0 truncate text-xs text-zinc-300">{r.label}</span>
          <span className="nums shrink-0 text-sm font-extrabold text-white">{r.value}</span>
        </Link>
      ))}
    </div>
  );
}

const severityStyle: Record<string, string> = {
  critical: "border-red-400/40 bg-red-400/10 text-red-200",
  high: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  medium: "border-brass-400/35 bg-brass-400/10 text-brass-200",
  low: "border-white/15 bg-white/[0.05] text-zinc-300",
};

export function MerchantHomeView(d: HomeViewData) {
  const bn = d.locale === "bn";
  const L = (b: string, e: string) => (bn ? b : e);
  const money = (n: number) => `৳${Math.round(n).toLocaleString(bn ? "bn-BD" : "en-US")}`;
  const maxTrend = Math.max(1, ...(d.trend ?? []).flatMap((p) => [p.bookings, p.enquiries]));

  return (
    <div className="space-y-4 text-zinc-100 sm:space-y-5">
      {/* Command header */}
      <header className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-gradient-to-br from-[#151d18] via-[#101613] to-[#0b100e] p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brass-500/10 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-zinc-400">
            <span>{d.dateLabel} · Asia/Dhaka</span>
            <span aria-hidden="true">•</span>
            <span>{d.updatedLabel}</span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-zinc-200">{d.roleLabel}</span>
            <span className="rounded-full border border-brass-500/30 bg-brass-500/10 px-2.5 py-1 text-brass-200">{d.planLabel}</span>
            {!d.paymentsEnabled ? (
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-amber-200">
                {L("পেইড প্ল্যান শীঘ্রই আসছে", "Paid plans coming soon")}
              </span>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="min-w-0 break-words text-2xl font-black tracking-tight text-white sm:text-3xl">{d.businessName}</h1>
            {d.industrySelected ? (
              <span className="max-w-full truncate rounded-full border border-brass-500/35 bg-brass-500/10 px-3 py-1 text-[11px] font-bold text-brass-200" title={d.industry}>{L("ইন্ডাস্ট্রি", "Industry")}: {d.industry}</span>
            ) : d.canEditIndustry ? (
              <IndustryPicker locale={d.locale} variant="pill" />
            ) : (
              <span className="inline-flex min-h-11 max-w-full items-center truncate rounded-full border border-amber-400/45 bg-amber-400/10 px-3 py-1 text-[11px] font-black text-amber-200">{d.industry}</span>
            )}
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400">
            {L("এক নজরে আজকের কাজ, ব্যবসার অবস্থা আর পরের পদক্ষেপ। যেকোনো অংশে ক্লিক করলেই বিস্তারিত পেজ খুলবে।", "Today's work, business health and next steps at a glance. Click any area for detail.")}
            {d.tagline ? <span className="text-zinc-500"> {d.tagline}</span> : null}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {d.quickActions.map((a) => (
              <Link
                key={a.href + a.label}
                href={a.href}
                className={a.primary
                  ? "inline-flex min-h-11 items-center rounded-xl bg-brass-500 px-4 text-xs font-black text-ink-950 transition hover:bg-brass-400"
                  : "inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/[0.045] px-4 text-xs font-bold text-zinc-100 transition hover:bg-white/[0.09]"}
              >
                {a.label}
              </Link>
            ))}
            <CopyLinkButton text={d.bookingLink} label={L("বুকিং লিংক কপি", "Copy booking link")} copiedLabel={L("কপি হয়েছে", "Copied")} />
            <a href={d.bookingLink} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/[0.045] px-4 text-xs font-bold text-zinc-100 hover:bg-white/[0.09]">
              {L("পাবলিক পেজ দেখুন", "View public page")} ↗
            </a>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500">
            <span className="min-w-0 truncate">{d.bookingLabel}: <span className="text-zinc-300">{d.bookingLink.replace(/^https?:\/\//, "")}</span></span>
            <span className="min-w-0 truncate">{L("এনকোয়ারি", "Enquiry")}: <span className="text-zinc-300">{d.enquiryLink.replace(/^https?:\/\//, "")}</span></span>
            <Link href="/merchant/qr?type=booking" className="font-bold text-brass-300 hover:text-brass-200">QR →</Link>
          </div>
        </div>
      </header>

      {d.errors.length ? (
        <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-400/[0.07] px-4 py-3 text-xs leading-relaxed text-red-100">
          {L("কিছু তথ্য এখন লোড করা যায়নি, তাই সেগুলো শূন্য হিসেবে দেখানো হয়নি: ", "Some data could not load, so it is not shown as zero: ")}
          {d.errors.join(", ")}. {L("পেজটি আবার লোড করুন।", "Please reload.")}
        </div>
      ) : null}
      {d.partial ? (
        <p className="px-1 text-[11px] text-zinc-500">{L("বড় ডেটার ক্ষেত্রে সারাংশ সীমিত রেকর্ড থেকে হিসাব করা হয়েছে; বিস্তারিত পেজে সম্পূর্ণ তালিকা দেখুন।", "For large data, summaries use a bounded record set; open the detail page for the full list.")}</p>
      ) : null}

      {/* Attention queue */}
      <section className={card} aria-label={L("আজকে মনোযোগ দিন", "Needs attention")}>
        <SectionHead
          title={L("আজকে মনোযোগ দিন", "Needs attention")}
          sub={L("শুধু যেখানে আপনার সিদ্ধান্ত বা কাজ ফল বদলাবে।", "Only where your decision or action changes the outcome.")}
        />
        {d.attention.length ? (
          <ul className="grid gap-2 lg:grid-cols-2">
            {d.attention.map((item) => (
              <li key={item.id}>
                {item.id === "industry" && d.canEditIndustry ? (
                  <IndustryPicker locale={d.locale} variant="attention" title={item.title} detail={item.detail} actionLabel={item.action} />
                ) : (
                <Link href={item.href} className="group flex min-h-11 items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 transition hover:border-brass-500/35 hover:bg-white/[0.045]">
                  <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${severityStyle[item.severity]}`}>
                    {item.severity === "critical" ? L("জরুরি", "Urgent") : item.severity === "high" ? L("গুরুত্বপূর্ণ", "High") : item.severity === "medium" ? L("খেয়াল করুন", "Medium") : L("পরে", "Low")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-bold leading-snug text-white">{item.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-400">{item.detail}</span>
                  </span>
                  <span className="shrink-0 text-xs font-black text-brass-300 group-hover:text-brass-200">{item.action} →</span>
                </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex min-h-11 items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] px-4 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300" aria-hidden="true">✓</span>
            <p className="text-sm font-semibold text-emerald-100">{L("সব ঠিক আছে — এখন জরুরি সিদ্ধান্ত বাকি নেই।", "All clear — no urgent decisions waiting.")}</p>
          </div>
        )}
      </section>

      {/* KPI strip */}
      <section aria-label={L("ব্যবসার সারসংক্ষেপ", "Business summary")} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {d.kpis.map((k) => (
          <Link key={k.label} href={k.href} className={`${card} group min-h-11 transition hover:border-brass-500/35`}>
            <span className="block truncate text-[10px] font-black uppercase tracking-[0.12em] text-zinc-400">{k.label}</span>
            <span className={`nums mt-2 block break-words text-2xl font-black tracking-tight sm:text-3xl ${k.tone ?? "text-white"}`}>{k.value}</span>
            <span className="mt-1 block text-[11px] leading-relaxed text-zinc-400">{k.sub}</span>
            <span className="mt-2 block text-[11px] font-bold text-brass-300/80 transition group-hover:text-brass-200">{L("বিস্তারিত", "Detail")} →</span>
          </Link>
        ))}
      </section>

      {/* Schedule + demand */}
      {(d.schedule || d.demand) ? (
        <div className="grid gap-4 xl:grid-cols-5">
          {d.schedule ? (
            <section className={`${card} xl:col-span-3`} aria-label={L("পরের সূচি", "Upcoming schedule")}>
              <SectionHead title={L("আজ ও পরের সূচি", "Today & upcoming")} sub={d.todaySummary ?? undefined} href="/merchant/bookings" action={L("সব বুকিং", "All bookings")} />
              {d.schedule.length ? (
                <ul className="divide-y divide-white/[0.05]">
                  {d.schedule.map((b) => (
                    <li key={b.id}>
                      <Link href="/merchant/bookings" className={rowLink}>
                        <span className="w-[86px] shrink-0">
                          <span className="nums block text-sm font-black text-white">{b.time}</span>
                          <span className="block text-[10px] text-zinc-500">{b.day}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-zinc-100">{b.customer}</span>
                          <span className="block truncate text-[11px] text-zinc-400">{b.service}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-bold text-zinc-300">{b.status}</span>
                          {b.advance > 0 ? <span className="nums mt-1 block text-[10px] text-zinc-500">{L("অগ্রিম চাওয়া", "Advance asked")} {money(b.advance)}</span> : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-white/[0.03] px-4 py-5 text-center text-xs leading-relaxed text-zinc-400">
                  {L("সামনে কোনো বুকিং নেই। বুকিং লিংক শেয়ার করুন বা সার্ভিস যাচাই করুন।", "No upcoming bookings. Share your booking link or check services.")}
                </p>
              )}
            </section>
          ) : null}

          {d.demand ? (
            <section className={`${card} xl:col-span-2`} aria-label={L("চাহিদা ও ইনবক্স", "Demand and inbox")}>
              <SectionHead title={L("চাহিদা ও ইনবক্স", "Demand & inbox")} sub={L("গত ৭ দিনের প্রকৃত কথোপকথন; unread অবস্থা Ajax-এ এখনো সংরক্ষিত হয় না।", "Real conversations, last 7 days; read state is not stored yet.")} href="/merchant/inbox" action={L("ইনবক্স", "Inbox")} />
              <StatRows rows={d.demand} />
              {d.threads?.length ? (
                <div className="mt-3 border-t border-white/[0.06] pt-3">
                  <p className="mb-1 px-3 text-[10px] font-black uppercase tracking-[0.12em] text-zinc-500">{L("সাম্প্রতিক কথোপকথন", "Recent conversations")}</p>
                  {d.threads.map((t) => (
                    <Link key={t.id} href={`/merchant/inbox/${t.id}`} className={rowLink}>
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200">{t.customer}</span>
                      <span className="shrink-0 text-[10px] text-zinc-500">{t.channel} · {t.when}</span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}

      {/* Pipeline + money */}
      {(d.pipeline || d.money) ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {d.pipeline ? (
            <section className={card} aria-label="Pipeline">
              <SectionHead title={L("লিড পাইপলাইন", "Lead pipeline")} sub={L("ধাপে ক্লিক করলে সেই ধাপের লিড দেখাবে। মূল্য কোট/বুকিং থেকে রেকর্ড করা, আয় নয়।", "Click a stage for its leads. Value is recorded quote/booking value, not revenue.")} href="/merchant/pipeline" action={L("পাইপলাইন", "Pipeline")} />
              <div className="grid grid-cols-2 gap-2">
                {d.pipeline.map((s) => (
                  <Link key={s.label} href={s.href} className="min-h-11 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 transition hover:border-brass-500/35">
                    <span className="block truncate text-[11px] font-bold text-zinc-400">{s.label}</span>
                    <span className="nums mt-1 block text-xl font-black text-white">{s.count}</span>
                    <span className="nums block text-[11px] text-zinc-500">{money(s.value)}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {d.money ? (
            <section className={card} aria-label={L("টাকা ও ইনভয়েস", "Money and invoices")}>
              <SectionHead title={L("টাকা ও ইনভয়েস", "Money & invoices")} sub={L("ইনভয়েসে রেকর্ড করা বাকি ও ম্যানুয়াল লেজার আলাদা করে দেখানো হয়েছে; Ajax দিয়ে সংগৃহীত বলে দাবি করা হয়নি।", "Invoice balance and manual ledger are separate; nothing is claimed as collected through Ajax.")} href="/merchant/invoices?tab=invoices" action={L("ইনভয়েস", "Invoices")} />
              <div className="-mx-1 divide-y divide-white/[0.05]">
                {d.money.map((m) => (
                  <Link key={m.label} href={m.href} className={rowLink}>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-zinc-200">{m.label}</span>
                      <span className="block text-[10px] text-zinc-500">{m.sub}</span>
                    </span>
                    <span className="nums shrink-0 text-sm font-black text-white">{m.value}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* Customers/services + Mitra/subscription */}
      {(d.customers || d.mitra || d.subscription) ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {d.customers ? (
            <section className={card} aria-label={L("গ্রাহক ও সার্ভিস", "Customers and services")}>
              <SectionHead title={`${d.customerPlural} · ${d.servicePlural}`} href="/merchant/contacts" action={L("সব গ্রাহক", "All customers")} />
              <StatRows rows={d.customers} />
              {d.topService ? (
                <Link href="/merchant/services" className={`${rowLink} mt-2 border border-brass-500/20 bg-brass-500/[0.05]`}>
                  <span className="text-xs text-zinc-300">{L("সবচেয়ে বেশি বুক হওয়া সার্ভিস (সাম্প্রতিক রেকর্ডে)", "Most booked service (recent records)")}</span>
                  <span className="max-w-[45%] truncate text-xs font-black text-brass-200">{d.topService}</span>
                </Link>
              ) : null}
            </section>
          ) : null}
          {(d.mitra || d.subscription) ? (
            <section className={card} aria-label="Mitra AI">
              <SectionHead title="Mitra AI · Subscription" href="/merchant/mitra" action="Mitra" />
              {d.mitra ? (
                <>
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="nums text-2xl font-black text-white">{d.mitra.balance}<span className="text-sm font-bold text-zinc-500"> / {d.mitra.cap} credits</span></p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {L("গত ৭ দিনে AI কাজ", "AI actions, last 7 days")}: <span className="nums font-bold text-zinc-200">{d.mitra.used7d}</span>
                        {" · "}{d.mitra.paused ? L("Mitra বন্ধ আছে", "Mitra paused") : L("Mitra চালু আছে", "Mitra active")}
                        {" · "}FAQ {L("উত্তর দেওয়া", "answered")}: <span className="nums font-bold text-zinc-200">{d.mitra.faqAnswered}</span>
                      </p>
                    </div>
                    <Link href="/merchant/decisions?filter=waiting" className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-brass-500/30 bg-brass-500/10 px-3 text-xs font-black text-brass-200 hover:bg-brass-500/20">
                      {L("সিদ্ধান্ত দেখুন", "Decisions")} →
                    </Link>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuenow={d.mitra.balance} aria-valuemin={0} aria-valuemax={Math.max(1, d.mitra.cap)} aria-label="AI credits">
                    <div className="h-full rounded-full bg-brass-400" style={{ width: `${Math.min(100, Math.max(0, (d.mitra.balance / Math.max(1, d.mitra.cap)) * 100))}%` }} />
                  </div>
                </>
              ) : null}
              {d.subscription ? (
                <Link href="/merchant/billing" className={`${rowLink} mt-3 border border-white/[0.07] bg-white/[0.025]`}>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-zinc-100">{d.subscription.plan} plan</span>
                    <span className="block text-[10px] text-zinc-500">
                      {d.subscription.pending
                        ? L("পেমেন্ট যাচাই বাকি; পেমেন্ট বন্ধ থাকলে সক্রিয় হবে না", "Payment verification pending; will not activate while payments are off")
                        : d.subscription.expires
                          ? `${L("মেয়াদ", "Expires")} ${d.subscription.expires}`
                          : d.paymentsEnabled ? L("প্ল্যান ও ব্যবহার দেখুন", "View plan and usage") : L("পেইড প্ল্যান শীঘ্রই আসছে", "Paid plans coming soon")}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-black text-brass-300">{L("বিলিং", "Billing")} →</span>
                </Link>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}

      {/* Growth + setup/support */}
      {(d.growth || d.setup) ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {d.growth ? (
            <section className={card} aria-label={L("গ্রোথ ও মার্কেটিং", "Growth and marketing")}>
              <SectionHead title={L("গ্রোথ ও মার্কেটিং", "Growth & marketing")} sub={L("শুধু সংরক্ষিত ক্যাম্পেইন/কুপন তথ্য। সংযুক্ত নয় এমন চ্যানেলের ফলাফল দেখানো হয়নি।", "Only stored campaign/coupon data. No results are shown for unconnected channels.")} href="/merchant/campaigns" action={L("ক্যাম্পেইন", "Campaigns")} />
              <div className="-mx-1 divide-y divide-white/[0.05]">
                {d.growth.map((g) => (
                  <Link key={g.label} href={g.href} className={rowLink}>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-zinc-200">{g.label}</span>
                      <span className="block text-[10px] text-zinc-500">{g.sub}</span>
                    </span>
                    <span className="nums shrink-0 text-sm font-black text-white">{g.value}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {d.setup ? (
            <section className={card} aria-label={L("সেটআপ ও সাপোর্ট", "Setup and support")}>
              <SectionHead
                title={L("ব্যবসা প্রস্তুতি", "Business readiness")}
                sub={`${d.setup.filter((s) => s.done).length}/${d.setup.length} ${L("সম্পন্ন", "complete")}`}
                href="/merchant/settings"
                action={L("সেটিংস", "Settings")}
              />
              <div className="grid gap-1 sm:grid-cols-2">
                {d.setup.map((s) => (
                  <Link key={s.label} href={s.href} className={rowLink}>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${s.done ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300"}`} aria-hidden="true">{s.done ? "✓" : "!"}</span>
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200">{s.label}</span>
                  </Link>
                ))}
              </div>
              {d.supportOpen !== null ? (
                <Link href="/merchant/support?filter=open" className={`${rowLink} mt-2 border border-white/[0.07] bg-white/[0.025]`}>
                  <span className="text-xs font-semibold text-zinc-200">{L("খোলা সাপোর্ট টিকিট", "Open support tickets")}</span>
                  <span className="nums text-sm font-black text-white">{d.supportOpen}</span>
                </Link>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}

      {/* Trend */}
      {d.trend ? (
        <section className={card} aria-label={L("গত ৭ দিনের ধারা", "Last 7 days trend")}>
          <SectionHead title={L("গত ৭ দিন: বুকিং ও এনকোয়ারি", "Last 7 days: bookings & enquiries")} sub={L("বুকিংয়ের তারিখ ও এনকোয়ারি তৈরির তারিখ অনুযায়ী প্রকৃত রেকর্ড।", "Real records by booking date and enquiry creation date.")} href="/merchant/inbox/insights?range=7" action={L("ইনসাইট", "Insights")} />
          <div className="flex items-end gap-2 sm:gap-3" role="img" aria-label={d.trend.map((p) => `${p.key}: ${p.bookings} ${L("বুকিং", "bookings")}, ${p.enquiries} ${L("এনকোয়ারি", "enquiries")}`).join("; ")}>
            {d.trend.map((p) => (
              <div key={p.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <div className="flex h-24 items-end gap-1">
                  <div className="w-2.5 rounded-t bg-brass-400 sm:w-3.5" style={{ height: `${Math.max(4, (p.bookings / maxTrend) * 96)}px` }} title={`${p.key} bookings ${p.bookings}`} />
                  <div className="w-2.5 rounded-t bg-cyan-400/80 sm:w-3.5" style={{ height: `${Math.max(4, (p.enquiries / maxTrend) * 96)}px` }} title={`${p.key} enquiries ${p.enquiries}`} />
                </div>
                <span className="nums text-[9px] text-zinc-500">{p.key.slice(5)}</span>
                <span className="nums text-[10px] font-bold text-zinc-300">{p.bookings}/{p.enquiries}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 flex flex-wrap gap-4 text-[10px] text-zinc-400">
            <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-brass-400" />{d.bookingPlural}</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-cyan-400/80" />{L("এনকোয়ারি", "Enquiries")}</span>
          </p>
          <details className="mt-2 text-[11px] text-zinc-400">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-zinc-300">{L("সংখ্যায় দেখুন", "View as numbers")}</summary>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left">
                <thead><tr className="text-zinc-500"><th className="py-1 pr-3">{L("তারিখ", "Date")}</th><th className="py-1 pr-3">{d.bookingPlural}</th><th className="py-1">{L("এনকোয়ারি", "Enquiries")}</th></tr></thead>
                <tbody>{d.trend.map((p) => (<tr key={p.key} className="border-t border-white/[0.05]"><td className="nums py-1 pr-3">{p.key}</td><td className="nums py-1 pr-3">{p.bookings}</td><td className="nums py-1">{p.enquiries}</td></tr>))}</tbody>
              </table>
            </div>
          </details>
        </section>
      ) : null}

      {/* Module directory */}
      <section className={card} aria-label={L("সব ফিচার", "All features")}>
        <SectionHead title={L("সব ফিচার এক জায়গায়", "Every feature, one place")} sub={L("ব্যস্ত সময়ে খুঁজতে হবে না; অবস্থা দেখে সরাসরি কাজের পেজে যান।", "No hunting when busy; see status and go straight to the work page.")} />
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {d.modules.map((group) => (
            <div key={group.title} className="min-w-0">
              <h3 className="mb-1 px-3 text-[10px] font-black uppercase tracking-[0.14em] text-brass-300">{group.title}</h3>
              <div className="divide-y divide-white/[0.04]">
                {group.items.map((item) => (
                  <Link key={item.href + item.label} href={item.href} className={`${rowLink} ${item.muted ? "opacity-70" : ""}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-zinc-100">{item.label}</span>
                      <span className="block truncate text-[10px] text-zinc-500">{item.detail}</span>
                    </span>
                    {item.badge ? <span className="nums shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-black text-zinc-200">{item.badge}</span> : null}
                    <span className="shrink-0 text-zinc-500" aria-hidden="true">›</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="px-1 pb-2 text-[10px] leading-relaxed text-zinc-500">
        {L("সংজ্ঞা: অগ্রিম চাওয়া মানে বুকিংয়ে রেকর্ড করা অগ্রিমের পরিমাণ, সংগৃহীত টাকা নয়। ইনভয়েস বাকি ও লেজার আলাদা উৎস। সংযুক্ত নয় এমন মার্কেটিং চ্যানেলের ফলাফল এখানে দেখানো হয় না।", "Definitions: advance asked is the amount recorded on a booking, not collected money. Invoice balance and ledger are separate sources. Unconnected marketing channels show no results here.")}
      </footer>
    </div>
  );
}
