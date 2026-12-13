import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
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
    <div className="max-w-4xl space-y-5">
      {/* Header and Subnav Pill Strip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-line-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink-900">{t(dict, "ib.title")}</h1>
          <p className="text-xs text-ink-600">Real-time omnichannel conversations handled by Mitra AI.</p>
        </div>
        <div className="inline-flex rounded-xl bg-paper-100 p-1 border border-line-200">
          <Link
            href="/merchant/inbox"
            className="rounded-lg bg-ink-900 px-3 py-1.5 text-xs font-semibold text-paper-50 shadow-xs"
          >
            {t(dict, "inbox.messages")}
          </Link>
          <Link
            href="/merchant/inbox/insights"
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-700 hover:text-ink-900 transition"
          >
            {t(dict, "inbox.insights")}
          </Link>
        </div>
      </div>

      {rows.length ? (
        <div className="space-y-2">
          {rows.map((c) => {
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
                className="group block cursor-pointer rounded-2xl border border-line-200 bg-white p-4 shadow-xs transition hover:border-line-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-paper-100 text-xs font-bold text-ink-800 border border-line-200 group-hover:bg-brass-100 group-hover:text-brass-900 transition">
                      {cust?.name ? cust.name.slice(0, 2).toUpperCase() : "CU"}
                    </div>
                    <div>
                      <span className="font-semibold text-sm text-ink-900">
                        {cust?.name ?? t(dict, "common.customer")}
                      </span>
                      <span className="nums ml-2 text-xs text-ink-500 font-mono">{cust?.phone}</span>
                    </div>
                  </div>
                  <span className="rounded-full bg-paper-100 px-2.5 py-0.5 text-[11px] font-medium text-ink-700 border border-line-200">
                    {c.consent_at ? t(dict, "ib.consentYes") : t(dict, "ib.consentManual")}
                  </span>
                </div>
                <div className="mt-2.5 pl-13">
                  <p className="truncate text-xs text-ink-700">
                    {last ? (
                      <>
                        <span className="font-semibold text-ink-900">{senderLabel}:</span> {last.body}
                      </>
                    ) : (
                      <span className="italic text-ink-400">{t(dict, "ib.emptyMsg")}</span>
                    )}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-ink-800">{t(dict, "ib.empty")}</p>
          <p className="mt-1 text-xs text-ink-500">New customer inquiries from your booking page or WhatsApp will show up here.</p>
        </div>
      )}
    </div>
  );
}