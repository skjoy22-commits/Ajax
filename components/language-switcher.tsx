import { getLocale } from "@/lib/i18n";

const labels: Record<string, string> = { en: "English", bn: "বাংলা" };

export default async function LanguageSwitcher() {
  const locale = await getLocale();
  const next = locale === "en" ? "bn" : "en";

  async function switchLocale() {
    "use server";
    const { cookies } = await import("next/headers");
    (await cookies()).set("ajax-locale", next, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }

  return (
    <form action={switchLocale}>
      <button
        type="submit"
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-semibold text-zinc-200 transition-all hover:border-brass-500/40 hover:bg-white/[0.1] hover:text-white"
        aria-label="Switch language"
        title={`Switch language to ${labels[next]}`}
      >
        <span className="text-brass-400">🌐</span>
        <span className="hidden min-[430px]:inline">{labels[next]}</span>
      </button>
    </form>
  );
}
