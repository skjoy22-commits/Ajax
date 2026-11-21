import { getLocale, getDict, t } from "@/lib/i18n";
import LanguageSwitcher from "@/components/language-switcher";

export const instant = false;

export default async function Home() {
  const locale = await getLocale();
  const d = getDict(locale);

  return (
    <main className="flex-1">
      {/* Header — ink zone */}
      <header className="bg-ink-900 text-paper-50">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-lg font-bold text-ink-900">
              এ
            </span>
            <span className="text-lg font-semibold">{t(d, "brand.name")}</span>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <a
              href="#start"
              className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-brass-500 px-4 py-2 font-medium text-ink-900 hover:bg-brass-400"
            >
              {t(d, "home.cta")}
            </a>
          </div>
        </div>
      </header>

      {/* Hero — paper zone */}
      <section className="mx-auto max-w-5xl px-4 py-16 text-center">
        <p className="text-sm font-semibold text-ink-700">
          {t(d, "home.eyebrow")}
        </p>
        <h1 className="mt-2 text-4xl font-bold text-ink-900">
          {t(d, "home.title")}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-ink-800">
          {t(d, "home.subtitle")}
        </p>
        <div
          id="start"
          className="mx-auto mt-8 max-w-sm rounded-2xl border border-line-200 bg-white p-6 text-left shadow-sm"
        >
          <p className="font-semibold text-ink-900">
            {t(d, "home.token.title")}
          </p>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="nums text-ink-800">{t(d, "home.token.start")}</li>
            <li>
              <span className="rounded-md bg-ok-500/10 px-2 py-0.5 text-ok-500">
                {t(d, "home.token.ok")}
              </span>{" "}
              <span className="rounded-md bg-warn-500/10 px-2 py-0.5 text-warn-500">
                {t(d, "home.token.warn")}
              </span>{" "}
              <span className="rounded-md bg-err-500/10 px-2 py-0.5 text-err-500">
                {t(d, "home.token.err")}
              </span>
            </li>
            <li>
              <input
                className="w-full rounded-lg border border-line-200 px-3 py-2 focus:outline-none"
                placeholder={t(d, "home.token.focus")}
              />
            </li>
          </ul>
        </div>
        <p className="mt-8 text-xs text-ink-700">{t(d, "home.phase")}</p>
      </section>
    </main>
  );
}


