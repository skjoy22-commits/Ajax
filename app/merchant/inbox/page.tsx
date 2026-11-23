import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getLocale, getDict, t } from "@/lib/i18n";

export default async function InboxPage() {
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

  const { data: convs } = await supabase
    .from("conversations")
    .select("id, channel, consent_at, customers(name, phone), messages(body, created_at, sender)")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  const rows = (convs ?? []) as Array<{
    id: string;
    channel: string;
    consent_at: string | null;
    customers: { name: string; phone: string }[] | null;
    messages: { body: string; created_at: string; sender: string }[] | null;
  }>;

  const locale = await getLocale();
  const dict = getDict(locale);

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold text-ink-900">{t(dict, "ib.title")}</h1>
      {rows.length ? (
        rows.map((c) => {
          const msgs = c.messages ?? [];
          const last = msgs[msgs.length - 1];
          const cust = c.customers?.[0];
          const senderLabel =
            last?.sender === "customer"
              ? t(dict, "common.customer")
              : last?.sender === "merchant"
                ? t(dict, "common.you")
                : t(dict, "common.chatbot");
          return (
            <a
              key={c.id}
              href={`/merchant/inbox/${c.id}`}
              className="block cursor-pointer rounded-2xl border border-line-200 bg-white p-4 hover:bg-paper-100"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-ink-900">
                  {cust?.name ?? t(dict, "common.customer")} ·{" "}
                  <span className="nums text-sm">{cust?.phone}</span>
                </span>
                <span className="text-xs text-ink-700">
                  {c.consent_at ? t(dict, "ib.consentYes") : t(dict, "ib.consentManual")}
                </span>
              </div>
              <p className="mt-1 truncate text-sm text-ink-800">
                {last ? `${senderLabel}: ${last.body}` : t(dict, "ib.emptyMsg")}
              </p>
            </a>
          );
        })
      ) : (
        <p className="rounded-2xl border border-line-200 bg-white p-6 text-sm text-ink-800">
          {t(dict, "ib.empty")}
        </p>
      )}
    </div>
  );
}