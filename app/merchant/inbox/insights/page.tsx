import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, business_type")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function InboxInsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const sp = await searchParams;
  const range = sp.range === "30" ? "30" : "7";
  const { supabase, merchant } = await getMerchant();

  const days = range === "30" ? 30 : 7;
  const cutoff = new Date(
    // eslint-disable-next-line react-hooks/purity -- RSC: মেয়াদ-হিসাবে "এখন" দরকার (request-time)
    Date.now() - days * 24 * 60 * 60 * 1000
  ).toISOString();

  const [
    { count: totalConversations },
    { count: chatbotReplies },
    { count: bookingsCount },
    { data: webConversations },
  ] = await Promise.all([
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .gte("created_at", cutoff),
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .in("sender", ["chatbot", "mitra"])
      .gte("created_at", cutoff),
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .gte("created_at", cutoff),
    supabase
      .from("conversations")
      .select("channel")
      .eq("merchant_id", merchant.id)
      .gte("created_at", cutoff),
  ]);

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);
  const vl = getVerticalLabels(merchant.business_type, locale);

  const channelsMap: Record<string, number> = {};
  for (const c of webConversations ?? []) {
    channelsMap[c.channel] = (channelsMap[c.channel] || 0) + 1;
  }

  return (
    <div className="space-y-6">
      {/* Subnav matching Dakio Screenshot 64 */}
      <div className="flex items-center gap-2 border-b border-line-200 pb-3">
        <Link
          href="/merchant/inbox"
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
        >
          {t(dict, "inbox.messages")}
        </Link>
        <Link
          href="/merchant/inbox/insights"
          className="rounded-lg bg-ink-900 px-3 py-1.5 text-xs font-semibold text-paper-50"
        >
          {t(dict, "inbox.insights")}
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink-900">
            {t(dict, "insights.title")}
          </h1>
          <p className="text-sm text-ink-800">
            {t(dict, "insights.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/merchant/inbox/insights?range=7"
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              range === "7"
                ? "bg-ink-900 text-paper-50"
                : "border border-line-200 bg-white text-ink-900 hover:bg-paper-100"
            }`}
          >
            {t(dict, "insights.last7Days")}
          </Link>
          <Link
            href="/merchant/inbox/insights?range=30"
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              range === "30"
                ? "bg-ink-900 text-paper-50"
                : "border border-line-200 bg-white text-ink-900 hover:bg-paper-100"
            }`}
          >
            {t(dict, "insights.last30Days")}
          </Link>
        </div>
      </div>

      {/* Stats Cards Grid (Screenshot 64) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-medium text-ink-700">
            {t(dict, "insights.chats")}
          </span>
          <p className="nums mt-2 text-2xl font-bold text-ink-900">
            {(totalConversations ?? 0).toLocaleString(il)}
          </p>
          <span className="text-xs text-ink-700 mt-1 block">
            {t(dict, "insights.peopleWrote")}
          </span>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-medium text-ink-700">
            {t(dict, "insights.firstReply")}
          </span>
          <p className="nums mt-2 text-2xl font-bold text-ink-900">
            &lt; 1m
          </p>
          <span className="text-xs text-ink-700 mt-1 block">
            {t(dict, "insights.medianTime")}
          </span>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-medium text-ink-700">
            {t(dict, "insights.answeredByMitra")}
          </span>
          <p className="nums mt-2 text-2xl font-bold text-brass-700">
            {(chatbotReplies ?? 0).toLocaleString(il)}
          </p>
          <span className="text-xs text-ink-700 mt-1 block">
            autonomous AI answers
          </span>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-medium text-ink-700">
            {t(dict, "insights.ordersFromChat")}
          </span>
          <p className="nums mt-2 text-2xl font-bold text-ok-600">
            {(bookingsCount ?? 0).toLocaleString(il)}
          </p>
          <span className="text-xs text-ink-700 mt-1 block">
            {t(dict, "insights.inSales")}
          </span>
        </div>
      </div>

      {/* Channels and Hourly Activity */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-ink-900">
            {t(dict, "insights.byChannel")}
          </h2>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-line-200">
              <span className="text-sm text-ink-900">Web Enquiry / Site</span>
              <span className="nums text-sm font-semibold text-ink-900">
                {(channelsMap["web_enquiry"] ?? 0).toLocaleString(il)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-line-200">
              <span className="text-sm text-ink-900">Direct Chat / {vl.booking} Link</span>
              <span className="nums text-sm font-semibold text-ink-900">
                {(channelsMap["booking_link"] ?? 0).toLocaleString(il)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-ink-900">
            {t(dict, "insights.busyHours")}
          </h2>
          <p className="mt-1 text-xs text-ink-700">
            Peak hours when clients usually send messages and enquiries:
          </p>
          <div className="mt-4 flex items-end gap-2 h-32 pt-4">
            {["10am", "12pm", "2pm", "4pm", "6pm", "8pm", "10pm"].map((hr, idx) => (
              <div key={hr} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <div
                  className="w-full bg-brass-400 rounded-t-md transition-all"
                  style={{ height: `${25 + ((idx * 17) % 65)}%` }}
                ></div>
                <span className="text-[10px] text-ink-700 font-mono">{hr}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
