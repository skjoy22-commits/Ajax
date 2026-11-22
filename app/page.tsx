import { getLocale, getDict, t } from "@/lib/i18n";
import LanguageSwitcher from "@/components/language-switcher";

export const instant = false;

export default async function Home() {
  const locale = await getLocale();
  const d = getDict(locale);

  return (
    <div className="flex min-h-screen flex-col bg-paper-50 text-ink-900">
      {/* নেভিগেশন বার — গাঢ় কালি ব্যাকগ্রাউন্ড */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-ink-900 text-paper-50 shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-500 text-lg font-bold text-ink-900 shadow-sm">
              এ
            </span>
            <span className="text-xl font-bold tracking-tight">
              {t(d, "brand.name")}
            </span>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <LanguageSwitcher />
            <a
              href="/login"
              className="text-sm font-medium text-paper-100 hover:text-white"
            >
              {t(d, "nav.login")}
            </a>
            <a
              href="/login"
              className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-brass-500 px-4 py-2 text-sm font-semibold text-ink-900 shadow-sm transition hover:bg-brass-400"
            >
              {t(d, "nav.start")}
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* হিরো সেকশন */}
        <section className="relative overflow-hidden px-4 pt-16 pb-20 text-center sm:px-6 lg:pt-24 lg:pb-28">
          <div className="mx-auto max-w-4xl">
            <span className="inline-flex items-center rounded-full border border-brass-500/40 bg-brass-100 px-3.5 py-1 text-xs font-semibold text-ink-900">
              {t(d, "hero.badge")}
            </span>

            <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-ink-900 sm:text-5xl lg:text-6xl">
              {t(d, "hero.title")}
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-ink-800 sm:text-lg">
              {t(d, "hero.subtitle")}
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <a
                href="/login"
                className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-brass-500 px-7 py-3 text-base font-bold text-ink-900 shadow-md transition hover:bg-brass-400 sm:w-auto"
              >
                {t(d, "hero.cta")}
              </a>
              <a
                href="/b/shop-a"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl border border-line-200 bg-white px-6 py-3 text-base font-semibold text-ink-900 shadow-sm transition hover:bg-paper-100 sm:w-auto"
              >
                {t(d, "hero.demo")} ↗
              </a>
            </div>

            <p className="mt-4 text-xs font-medium text-ink-700">
              {t(d, "hero.trust")}
            </p>
          </div>

          {/* প্রডাক্ট ইন্টারফেস প্রিভিউ কার্ড (কালি ও পিতল নকশা) */}
          <div className="mx-auto mt-14 max-w-4xl rounded-2xl border border-line-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-line-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-err-500" />
                <span className="h-3 w-3 rounded-full bg-warn-500" />
                <span className="h-3 w-3 rounded-full bg-ok-500" />
                <span className="ml-2 font-mono text-xs text-ink-700">ajax.app/b/glamour-parlor</span>
              </div>
              <span className="rounded-md bg-ok-500/10 px-2.5 py-0.5 text-xs font-semibold text-ok-600">
                লাইভ স্লট বুকিং প্রিভিউ
              </span>
            </div>

            <div className="mt-6 grid gap-6 text-left md:grid-cols-2">
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-700">
                  জনপ্রিয় সার্ভিসসমূহ
                </p>
                <div className="rounded-xl border border-brass-500 bg-brass-100/30 p-3.5">
                  <div className="flex justify-between font-semibold text-ink-900">
                    <span>ব্রাইডাল প্রিমিয়াম মেকআপ</span>
                    <span className="nums">৳৮,৫০০</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-700">সময়: ১২০ মিনিট · অগ্রিম প্রযোজ্য</p>
                </div>
                <div className="rounded-xl border border-line-200 bg-paper-50 p-3.5">
                  <div className="flex justify-between font-medium text-ink-900">
                    <span>হায়ার স্পা ও ট্রিটমেন্ট</span>
                    <span className="nums">৳১,২০০</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-700">সময়: ৪৫ মিনিট</p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-700">
                  উপলব্ধ ফ্রি স্লট (আজকের জন্য)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" className="nums rounded-lg border border-brass-500 bg-brass-500 py-2 text-center text-xs font-bold text-ink-900 shadow-sm">
                    ০২:৩০ PM (নির্বাচিত)
                  </button>
                  <button type="button" className="nums rounded-lg border border-line-200 bg-paper-100 py-2 text-center text-xs font-medium text-ink-900">
                    ০৪:০০ PM
                  </button>
                  <button type="button" className="nums rounded-lg border border-line-200 bg-paper-100 py-2 text-center text-xs font-medium text-ink-900">
                    ০৫:১৫ PM
                  </button>
                  <button type="button" className="nums rounded-lg border border-line-200 bg-paper-100 py-2 text-center text-xs font-medium text-ink-900">
                    ০৭:০০ PM
                  </button>
                </div>
                <div className="rounded-xl bg-paper-100 p-3 text-xs text-ink-800">
                  ✓ ডাবল-বুকিং লক সক্রিয় · ২৪ ঘণ্টা ও ২ ঘণ্টা আগে স্বয়ংক্রিয় SMS নোটিফিকেশন পাঠানো হবে।
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* কোর ফিচারসমূহ (৪টি পিলার) */}
        <section className="border-t border-line-200 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-brass-700">
                {t(d, "features.eyebrow")}
              </span>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink-900 sm:text-4xl">
                {t(d, "features.title")}
              </h2>
            </div>

            <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-line-200 bg-paper-50 p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500 text-lg font-bold text-ink-900 shadow-sm">
                  🔗
                </div>
                <h3 className="mt-4 text-base font-bold text-ink-900">
                  {t(d, "features.f1.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-800">
                  {t(d, "features.f1.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-line-200 bg-paper-50 p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500 text-lg font-bold text-ink-900 shadow-sm">
                  ⏰
                </div>
                <h3 className="mt-4 text-base font-bold text-ink-900">
                  {t(d, "features.f2.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-800">
                  {t(d, "features.f2.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-line-200 bg-paper-50 p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500 text-lg font-bold text-ink-900 shadow-sm">
                  💬
                </div>
                <h3 className="mt-4 text-base font-bold text-ink-900">
                  {t(d, "features.f3.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-800">
                  {t(d, "features.f3.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-line-200 bg-paper-50 p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500 text-lg font-bold text-ink-900 shadow-sm">
                  🛡️
                </div>
                <h3 className="mt-4 text-base font-bold text-ink-900">
                  {t(d, "features.f4.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-800">
                  {t(d, "features.f4.desc")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ৩টি সহজ ধাপ */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-brass-700">
                {t(d, "steps.eyebrow")}
              </span>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink-900 sm:text-4xl">
                {t(d, "steps.title")}
              </h2>
            </div>

            <div className="mt-12 grid gap-8 md:grid-cols-3">
              <div className="rounded-2xl border border-line-200 bg-white p-7 shadow-sm">
                <span className="nums text-3xl font-black text-brass-700">
                  {t(d, "steps.s1.num")}
                </span>
                <h3 className="mt-3 text-lg font-bold text-ink-900">
                  {t(d, "steps.s1.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-800">
                  {t(d, "steps.s1.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-line-200 bg-white p-7 shadow-sm">
                <span className="nums text-3xl font-black text-brass-700">
                  {t(d, "steps.s2.num")}
                </span>
                <h3 className="mt-3 text-lg font-bold text-ink-900">
                  {t(d, "steps.s2.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-800">
                  {t(d, "steps.s2.desc")}
                </p>
              </div>

              <div className="rounded-2xl border border-line-200 bg-white p-7 shadow-sm">
                <span className="nums text-3xl font-black text-brass-700">
                  {t(d, "steps.s3.num")}
                </span>
                <h3 className="mt-3 text-lg font-bold text-ink-900">
                  {t(d, "steps.s3.title")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-800">
                  {t(d, "steps.s3.desc")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* প্রাইসিং সেকশন */}
        <section className="border-t border-line-200 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-brass-700">
                {t(d, "pricing.eyebrow")}
              </span>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink-900 sm:text-4xl">
                {t(d, "pricing.title")}
              </h2>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {/* Free */}
              <div className="flex flex-col justify-between rounded-2xl border border-line-200 bg-paper-50 p-6">
                <div>
                  <h3 className="text-lg font-bold text-ink-900">{t(d, "pricing.free.name")}</h3>
                  <p className="nums mt-2 text-3xl font-black text-ink-900">{t(d, "pricing.free.price")}</p>
                  <p className="mt-2 text-xs text-ink-700">{t(d, "pricing.free.desc")}</p>
                  <ul className="mt-5 space-y-2 text-xs text-ink-800">
                    <li>✓ ১টি বুকিং লিংক ও QR</li>
                    <li>✓ আনলিমিটেড বুকিং স্লট</li>
                    <li>✓ ইনবক্স ও এনকোয়ারি ফর্ম</li>
                  </ul>
                </div>
                <a
                  href="/login"
                  className="mt-6 block rounded-xl border border-line-200 bg-white py-2.5 text-center text-sm font-semibold text-ink-900 hover:bg-paper-100"
                >
                  ফ্রিতে শুরু করুন
                </a>
              </div>

              {/* Growth */}
              <div className="relative flex flex-col justify-between rounded-2xl border-2 border-brass-500 bg-white p-6 shadow-md">
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brass-500 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-900">
                  সর্বাধিক জনপ্রিয়
                </span>
                <div>
                  <h3 className="text-lg font-bold text-ink-900">{t(d, "pricing.growth.name")}</h3>
                  <p className="nums mt-2 text-3xl font-black text-ink-900">
                    {t(d, "pricing.growth.price")}<span className="text-sm font-normal text-ink-700"> /মাস</span>
                  </p>
                  <p className="mt-2 text-xs text-ink-700">{t(d, "pricing.growth.desc")}</p>
                  <ul className="mt-5 space-y-2 text-xs text-ink-800">
                    <li>✓ ৩০০টি স্বয়ংক্রিয় SMS রিমাইন্ডার</li>
                    <li>✓ ৭,৫০০ AI চ্যাটবট ক্রেডিট</li>
                    <li>✓ অগ্রিম পেমেন্ট ট্র্যাকিং</li>
                    <li>✓ অগ্রাধিকার ভিত্তিক সাপোর্ট</li>
                  </ul>
                </div>
                <a
                  href="/login"
                  className="mt-6 block rounded-xl bg-brass-500 py-2.5 text-center text-sm font-bold text-ink-900 hover:bg-brass-400"
                >
                  গ্রোথ প্ল্যান নিন
                </a>
              </div>

              {/* Business */}
              <div className="flex flex-col justify-between rounded-2xl border border-line-200 bg-paper-50 p-6">
                <div>
                  <h3 className="text-lg font-bold text-ink-900">{t(d, "pricing.business.name")}</h3>
                  <p className="nums mt-2 text-3xl font-black text-ink-900">
                    {t(d, "pricing.business.price")}<span className="text-sm font-normal text-ink-700"> /মাস</span>
                  </p>
                  <p className="mt-2 text-xs text-ink-700">{t(d, "pricing.business.desc")}</p>
                  <ul className="mt-5 space-y-2 text-xs text-ink-800">
                    <li>✓ ১,০০০টি স্বয়ংক্রিয় SMS রিমাইন্ডার</li>
                    <li>✓ ২৫,০০০ AI ক্রেডিট</li>
                    <li>✓ ৫টি মাল্টি-চ্যানেল কানেক্টিভিটি</li>
                    <li>✓ ডেডিকেটেড ম্যানেজার সহায়তা</li>
                  </ul>
                </div>
                <a
                  href="/login"
                  className="mt-6 block rounded-xl border border-line-200 bg-white py-2.5 text-center text-sm font-semibold text-ink-900 hover:bg-paper-100"
                >
                  বিজনেস প্ল্যান নিন
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* বটম CTA ব্যানার — গাঢ় কালি জোন */}
        <section className="bg-ink-900 py-16 text-paper-50 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <h2 className="text-2xl font-bold sm:text-4xl">
              {t(d, "cta.title")}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-paper-100 sm:text-base">
              {t(d, "cta.subtitle")}
            </p>
            <div className="mt-8">
              <a
                href="/login"
                className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-brass-500 px-8 py-3 text-base font-bold text-ink-900 shadow-md transition hover:bg-brass-400"
              >
                {t(d, "cta.button")}
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ফুটার */}
      <footer className="border-t border-line-200 bg-paper-100 py-8 text-xs text-ink-700">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-brass-500 text-xs font-bold text-ink-900">
              এ
            </span>
            <span className="font-semibold text-ink-900">এজাক্স (Ajax)</span>
            <span>— {t(d, "footer.rights")}</span>
          </div>
          <div>
            <p>{t(d, "footer.made")}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
