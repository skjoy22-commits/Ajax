import { getLocale, getDict, t } from "@/lib/i18n";
import { arePaymentsEnabled } from "@/lib/subscription";
import LanguageSwitcher from "@/components/language-switcher";

export const instant = false;

export default async function Home() {
  const locale = await getLocale();
  const d = getDict(locale);
  const paymentsEnabled = arePaymentsEnabled();

  return (
    <div className="flex min-h-dvh flex-col bg-[#080C0B] text-zinc-100 selection:bg-brass-500/30 selection:text-brass-300 antialiased">
      {/* Top Navigation Bar — Obsidian Glass Header */}
      <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#080C0B]/85 backdrop-blur-xl shadow-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-500 text-lg font-black text-ink-950 shadow-sm shadow-brass-500/20">
              এ
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black tracking-tight text-white">
                {t(d, "brand.name")}
              </span>
              <span className="hidden text-[10px] font-bold text-brass-400 uppercase tracking-widest min-[430px]:inline">
                PRO
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <LanguageSwitcher />
            <a
              href="/login"
              className="text-xs sm:text-sm font-semibold text-zinc-300 hover:text-white transition"
            >
              {t(d, "nav.login")}
            </a>
            <a
              href="/login?mode=signup"
              className="inline-flex min-h-11 cursor-pointer items-center rounded-xl metallic-brass-btn px-3 py-2 sm:px-4 text-xs sm:text-sm font-bold text-ink-950 shadow-md transition hover:scale-[1.02]"
            >
              {t(d, "nav.start")}
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section — Minimalist Luxury Glow */}
        <section className="relative overflow-hidden px-4 pt-16 pb-20 text-center sm:px-6 lg:pt-24 lg:pb-28">
          {/* Subtle Ambient Radial Glow */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-brass-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative mx-auto max-w-4xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-brass-500/30 bg-brass-500/10 px-4 py-1.5 text-xs font-semibold text-brass-300 shadow-sm backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-brass-400 animate-pulse" />
              {t(d, "hero.badge")}
            </span>

            <h1 className="mt-8 text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.15]">
              <span className="bg-gradient-to-b from-white via-zinc-100 to-zinc-400 bg-clip-text text-transparent">
                {t(d, "hero.title")}
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg leading-relaxed text-zinc-400">
              {t(d, "hero.subtitle")}
            </p>

            <div className="mt-10 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <a
                href="/login?mode=signup"
                className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl metallic-brass-btn px-8 py-3 text-sm sm:text-base font-black text-ink-950 shadow-lg shadow-brass-500/25 transition hover:scale-[1.02] sm:w-auto"
              >
                {t(d, "hero.cta")}
              </a>
              <a
                href="/b/shop-a"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-6 py-3 text-sm sm:text-base font-semibold text-zinc-200 shadow-sm backdrop-blur-md transition hover:bg-white/[0.08] hover:text-white hover:border-brass-500/40 sm:w-auto"
              >
                {t(d, "hero.demo")} ↗
              </a>
            </div>

            <p className="mt-4 text-xs font-medium text-zinc-500">
              {t(d, paymentsEnabled ? "hero.trust" : "hero.trustPaymentsOff")}
            </p>
          </div>

          {/* Product Interface Preview Mockup Card (Obsidian Glass & Brass) */}
          <div className="relative mx-auto mt-16 max-w-4xl rounded-2xl border border-white/[0.12] bg-[#121915]/90 p-5 shadow-2xl backdrop-blur-2xl sm:p-7">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-red-500/80" />
                <span className="h-3 w-3 rounded-full bg-amber-500/80" />
                <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
                <span className="ml-2 font-mono text-xs text-zinc-400">ajax.app/b/glamour-parlor</span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                লাইভ স্লট বুকিং প্রিভিউ
              </span>
            </div>

            <div className="mt-6 grid gap-6 text-left md:grid-cols-2">
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  জনপ্রিয় সার্ভিসসমূহ
                </p>
                <div className="rounded-xl border border-brass-500/50 bg-brass-500/10 p-4 shadow-sm">
                  <div className="flex justify-between font-bold text-white text-sm">
                    <span>ব্রাইডাল প্রিমিয়াম মেকআপ</span>
                    <span className="nums text-brass-400">৳৮,৫০০</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-300">সময়: ১২০ মিনিট · অগ্রিম ২০% প্রযোজ্য</p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-white/20">
                  <div className="flex justify-between font-semibold text-zinc-200 text-sm">
                    <span>হায়ার স্পা ও ট্রিটমেন্ট</span>
                    <span className="nums text-white">৳১,২০০</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">সময়: ৪৫ মিনিট</p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  উপলব্ধ ফ্রি স্লট (আজকের জন্য)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" className="nums rounded-xl border border-brass-500 bg-brass-500 py-2.5 text-center text-xs font-bold text-ink-950 shadow-sm cursor-pointer">
                    ০২:৩০ PM (নির্বাচিত)
                  </button>
                  <button type="button" className="nums rounded-xl border border-white/[0.08] bg-white/[0.04] py-2.5 text-center text-xs font-medium text-zinc-200 hover:border-brass-500/40 hover:text-white cursor-pointer">
                    ০৪:০০ PM
                  </button>
                  <button type="button" className="nums rounded-xl border border-white/[0.08] bg-white/[0.04] py-2.5 text-center text-xs font-medium text-zinc-200 hover:border-brass-500/40 hover:text-white cursor-pointer">
                    ০৫:১৫ PM
                  </button>
                  <button type="button" className="nums rounded-xl border border-white/[0.08] bg-white/[0.04] py-2.5 text-center text-xs font-medium text-zinc-200 hover:border-brass-500/40 hover:text-white cursor-pointer">
                    ০৭:০০ PM
                  </button>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-zinc-300 leading-relaxed">
                  ✓ ডাবল-বুকিং লক সক্রিয় · ২৪ ঘণ্টা ও ২ ঘণ্টা আগে স্বয়ংক্রিয় SMS ও WhatsApp নোটিফিকেশন পাঠানো হয়।
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Features Section (4 Pillars) */}
        <section className="border-t border-white/[0.08] bg-[#0B100E] py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-widest text-brass-400">
                {t(d, "features.eyebrow")}
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {t(d, "features.title")}
              </h2>
            </div>

            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 transition duration-200 hover:border-brass-500/40 hover:bg-white/[0.04] hover:scale-[1.02] shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500/10 border border-brass-500/30 text-lg font-bold text-brass-400 shadow-sm">
                  🔗
                </div>
                <h3 className="mt-5 text-base font-bold text-white tracking-tight">
                  {t(d, "features.f1.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {t(d, "features.f1.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 transition duration-200 hover:border-brass-500/40 hover:bg-white/[0.04] hover:scale-[1.02] shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500/10 border border-brass-500/30 text-lg font-bold text-brass-400 shadow-sm">
                  ⏰
                </div>
                <h3 className="mt-5 text-base font-bold text-white tracking-tight">
                  {t(d, "features.f2.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {t(d, "features.f2.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 transition duration-200 hover:border-brass-500/40 hover:bg-white/[0.04] hover:scale-[1.02] shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500/10 border border-brass-500/30 text-lg font-bold text-brass-400 shadow-sm">
                  💬
                </div>
                <h3 className="mt-5 text-base font-bold text-white tracking-tight">
                  {t(d, "features.f3.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {t(d, "features.f3.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 transition duration-200 hover:border-brass-500/40 hover:bg-white/[0.04] hover:scale-[1.02] shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500/10 border border-brass-500/30 text-lg font-bold text-brass-400 shadow-sm">
                  🛡️
                </div>
                <h3 className="mt-5 text-base font-bold text-white tracking-tight">
                  {t(d, "features.f4.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {t(d, "features.f4.desc")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3 Easy Steps Section */}
        <section className="py-20 sm:py-28 bg-[#080C0B]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-widest text-brass-400">
                {t(d, "steps.eyebrow")}
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {t(d, "steps.title")}
              </h2>
            </div>

            <div className="mt-14 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-8 shadow-sm transition hover:border-brass-500/30 hover:bg-white/[0.04]">
                <span className="nums text-4xl font-black text-brass-400 block font-mono">
                  {t(d, "steps.s1.num")}
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">
                  {t(d, "steps.s1.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {t(d, "steps.s1.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-8 shadow-sm transition hover:border-brass-500/30 hover:bg-white/[0.04]">
                <span className="nums text-4xl font-black text-brass-400 block font-mono">
                  {t(d, "steps.s2.num")}
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">
                  {t(d, "steps.s2.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {t(d, "steps.s2.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-8 shadow-sm transition hover:border-brass-500/30 hover:bg-white/[0.04]">
                <span className="nums text-4xl font-black text-brass-400 block font-mono">
                  {t(d, "steps.s3.num")}
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">
                  {t(d, "steps.s3.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {t(d, "steps.s3.desc")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section — Dark Glass Tiers */}
        <section className="border-t border-white/[0.08] bg-[#0B100E] py-20 sm:py-28">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-widest text-brass-400">
                {t(d, "pricing.eyebrow")}
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {t(d, "pricing.title")}
              </h2>
              {!paymentsEnabled ? (
                <p className="mx-auto mt-3 max-w-2xl text-sm text-zinc-400">{t(d, "pricing.paymentsOffNote")}</p>
              ) : null}
            </div>

            <div className="mt-14 grid gap-6 md:grid-cols-3 items-stretch">
              {/* Free Tier */}
              <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.02] p-7 transition hover:border-white/20">
                <div>
                  <h3 className="text-lg font-bold text-white">{t(d, "pricing.free.name")}</h3>
                  <p className="nums mt-3 text-4xl font-black text-white">{t(d, "pricing.free.price")}</p>
                  <p className="mt-2 text-xs text-zinc-400">{t(d, "pricing.free.desc")}</p>
                  <ul className="mt-6 space-y-2.5 text-xs text-zinc-300">
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ১টি বুকিং লিংক ও QR</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> আনলিমিটেড বুকিং স্লট</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ইনবক্স ও এনকোয়ারি ফর্ম</li>
                  </ul>
                </div>
                <a
                  href="/login"
                  className="mt-8 block rounded-xl border border-white/10 bg-white/5 py-2.5 text-center text-xs font-bold text-white hover:bg-white/10 transition"
                >
                  ফ্রিতে শুরু করুন
                </a>
              </div>

              {/* Growth Tier (Featured) */}
              <div className="relative flex flex-col justify-between rounded-2xl border-2 border-brass-500 bg-[#121915] p-7 shadow-2xl shadow-brass-500/10">
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brass-500 px-3.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-ink-950 shadow-md">
                  সর্বাধিক জনপ্রিয়
                </span>
                <div>
                  <h3 className="text-lg font-bold text-white">{t(d, "pricing.growth.name")}</h3>
                  <p className="nums mt-3 text-4xl font-black text-white">
                    {t(d, "pricing.growth.price")}<span className="text-sm font-normal text-zinc-400"> /মাস</span>
                  </p>
                  <p className="mt-2 text-xs text-zinc-400">{t(d, "pricing.growth.desc")}</p>
                  <ul className="mt-6 space-y-2.5 text-xs text-zinc-200">
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ৩০০টি স্বয়ংক্রিয় SMS রিমাইন্ডার</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ৭,৫০০ AI চ্যাটবট ক্রেডিট</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> অগ্রিম পেমেন্ট ট্র্যাকিং</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> অগ্রাধিকার ভিত্তিক সাপোর্ট</li>
                  </ul>
                </div>
                <a
                  href="/login"
                  className="mt-8 block rounded-xl metallic-brass-btn py-2.5 text-center text-xs font-black text-ink-950 shadow-md hover:scale-[1.02] transition"
                >
                  {paymentsEnabled ? "গ্রোথ প্ল্যান নিন" : t(d, "pricing.comingSoon")}
                </a>
              </div>

              {/* Business Tier */}
              <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.02] p-7 transition hover:border-white/20">
                <div>
                  <h3 className="text-lg font-bold text-white">{t(d, "pricing.business.name")}</h3>
                  <p className="nums mt-3 text-4xl font-black text-white">
                    {t(d, "pricing.business.price")}<span className="text-sm font-normal text-zinc-400"> /মাস</span>
                  </p>
                  <p className="mt-2 text-xs text-zinc-400">{t(d, "pricing.business.desc")}</p>
                  <ul className="mt-6 space-y-2.5 text-xs text-zinc-300">
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ১,০০০টি স্বয়ংক্রিয় SMS রিমাইন্ডার</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ২৫,০০০ AI ক্রেডিট</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ৫টি মাল্টি-চ্যানেল কানেক্টিভিটি</li>
                    <li className="flex items-center gap-2"><span className="text-brass-400">✓</span> ডেডিকেটেড ম্যানেজার সহায়তা</li>
                  </ul>
                </div>
                <a
                  href="/login"
                  className="mt-8 block rounded-xl border border-white/10 bg-white/5 py-2.5 text-center text-xs font-bold text-white hover:bg-white/10 transition"
                >
                  {paymentsEnabled ? "বিজনেস প্ল্যান নিন" : t(d, "pricing.comingSoon")}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA Zone — Metallic Glow */}
        <section className="relative overflow-hidden py-20 text-center sm:py-28 bg-[#080C0B] border-t border-white/[0.08]">
          <div className="absolute inset-0 bg-radial from-brass-500/10 via-transparent to-transparent opacity-60 pointer-events-none" />
          <div className="relative mx-auto max-w-4xl px-4 sm:px-6">
            <h2 className="text-2xl font-black text-white sm:text-4xl tracking-tight">
              {t(d, "cta.title")}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              {t(d, "cta.subtitle")}
            </p>
            <div className="mt-8">
              <a
                href="/login"
                className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl metallic-brass-btn px-9 py-3 text-sm sm:text-base font-black text-ink-950 shadow-xl shadow-brass-500/30 transition hover:scale-[1.02]"
              >
                {t(d, "cta.button")}
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer — Dark Obsidian Slate */}
      <footer className="border-t border-white/[0.08] bg-[#050807] py-8 text-xs text-zinc-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brass-500 text-xs font-black text-ink-950 shadow-xs">
              এ
            </span>
            <span className="font-bold text-zinc-300">এজাক্স (Ajax)</span>
            <span>— {t(d, "footer.rights")}</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              সিস্টেম সচল
            </span>
            <p className="text-zinc-500">{t(d, "footer.made")}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
