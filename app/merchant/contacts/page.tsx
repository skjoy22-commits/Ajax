import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getLocale, getDict, t } from "@/lib/i18n";

export default async function ContactsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");

  const { data: customers } = await supabase
    .from("customers")
    .select("name, phone, created_at")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  const locale = await getLocale();
  const dict = getDict(locale);

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-ink-900">
        {t(dict, "ct.title")} ({customers?.length ?? 0})
      </h1>
      <ul className="divide-y divide-line-200 rounded-2xl border border-line-200 bg-white">
        {(customers ?? []).map((c) => (
          <li key={c.phone} className="flex items-center justify-between px-4 py-3">
            <span className="text-ink-900">{c.name}</span>
            <span className="nums text-sm text-ink-800">{c.phone}</span>
          </li>
        ))}
        {!customers?.length ? (
          <li className="px-4 py-6 text-sm text-ink-800">
            {t(dict, "ct.empty")}
          </li>
        ) : null}
      </ul>
    </div>
  );
}