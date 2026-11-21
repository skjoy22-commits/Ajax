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
        className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line-200 bg-white px-3 text-sm text-ink-900 hover:bg-paper-100"
        aria-label="Switch language"
      >
        {labels[next]}
      </button>
    </form>
  );
}
