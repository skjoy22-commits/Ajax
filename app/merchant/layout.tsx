import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getLocale, getDict, t } from "@/lib/i18n";

export default async function MerchantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();

  if (!merchant) redirect("/onboarding");

  const locale = await getLocale();
  const dict = getDict(locale);

  const nav = [
    { href: "/merchant", label: t(dict, "nav.home") },
    { href: "/merchant/services", label: t(dict, "nav.services") },
    { href: "/merchant/bookings", label: t(dict, "nav.bookings") },
    { href: "/merchant/inbox", label: t(dict, "nav.inbox") },
    { href: "/merchant/decisions", label: t(dict, "nav.decisions") },
    { href: "/merchant/contacts", label: t(dict, "nav.contacts") },
    { href: "/merchant/billing", label: t(dict, "nav.billing") },
    { href: "/merchant/booking-settings", label: t(dict, "nav.bookingSettings") },
    { href: "/merchant/settings", label: t(dict, "nav.settings") },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-ink-900 text-paper-50">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brass-500 text-sm font-bold text-ink-900">
              {t(dict, "common.brandMark")}
            </span>
            <span className="font-semibold">{merchant.name}</span>
          </div>
          <form
            action={async () => {
              "use server";
              const sb = await createClient();
              await sb.auth.signOut();
              redirect("/login");
            }}
          >
            <button className="cursor-pointer rounded-lg border border-paper-50/30 px-3 py-1.5 text-sm hover:bg-white/10">
              {t(dict, "nav.logout")}
            </button>
          </form>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
          {nav.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-lg px-3 text-sm hover:bg-white/10"
            >
              {n.label}
            </a>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}