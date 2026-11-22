import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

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

  const nav = [
    { href: "/merchant", label: "হোম" },
    { href: "/merchant/services", label: "সার্ভিস" },
    { href: "/merchant/bookings", label: "বুকিং" },
    { href: "/merchant/inbox", label: "ইনবক্স" },
    { href: "/merchant/decisions", label: "ডিসিশন" },
    { href: "/merchant/contacts", label: "কনট্যাক্ট" },
    { href: "/merchant/billing", label: "বিলিং" },
    { href: "/merchant/booking-settings", label: "বুকিং সেটিংস" },
    { href: "/merchant/settings", label: "সেটিংস" },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-ink-900 text-paper-50">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brass-500 text-sm font-bold text-ink-900">
              এ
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
              লগআউট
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
