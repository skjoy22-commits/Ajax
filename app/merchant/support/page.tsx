import { requireMerchantAccess } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";

async function getMerchant() {
  return requireMerchantAccess("home");
}

async function createTicket(formData: FormData) {
  "use server";
  const subject = String(formData.get("subject") || "").trim().slice(0, 200);
  const message = String(formData.get("message") || "").trim().slice(0, 5000);
  const categoryRaw = String(formData.get("category") || "general").trim();
  const category = ["general","billing","technical","account"].includes(categoryRaw) ? categoryRaw : "general";
  if (!subject || !message) return;

  const { supabase, merchant } = await getMerchant();

  await supabase.from("support_tickets").insert({
    merchant_id: merchant.id,
    subject,
    message,
    category,
    status: "open",
  });

  revalidatePath("/merchant/support");
  redirect("/merchant/support");
}

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; new?: string }>;
}) {
  const sp = await searchParams;
  const filter = sp.filter || "all";
  const showNewModal = sp.new === "1";
  const { supabase, merchant } = await getMerchant();

  let query = supabase
    .from("support_tickets")
    .select("id, subject, message, category, status, created_at, updated_at")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (["open","resolved","closed"].includes(filter)) {
    query = query.eq("status", filter);
  }

  const { data: tickets } = await query;
  const rows = tickets ?? [];
  const ticketMessages = new Map<string, Array<{ id: string; author_type: string; body: string; created_at: string }>>();
  await Promise.all(rows.map(async (ticket) => {
    const { data } = await supabase.rpc("get_support_ticket_messages", { p_ticket: ticket.id });
    if (Array.isArray(data)) ticketMessages.set(ticket.id, data);
  }));

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            {t(dict, "support.title")}
          </h1>
          <p className="text-sm text-zinc-300 mt-0.5">
            {t(dict, "support.intro")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {["all", "open", "resolved", "closed"].map((f) => (
            <Link
              key={f}
              href={`/merchant/support?filter=${f}`}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${filter === f
                  ? "bg-brass-500 text-ink-950 shadow-xs font-bold"
                  : "border border-white/10 bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10"
                }`}
            >
              {f === "all"
                ? t(dict, "support.filterAll")
                : f === "open"
                  ? t(dict, "support.filterOpen")
                  : f === "resolved"
                    ? t(dict, "support.filterResolved")
                    : t(dict, "support.filterClosed")}
            </Link>
          ))}
          <Link
            href="/merchant/support?new=1"
            className="inline-flex min-h-9 cursor-pointer items-center rounded-xl bg-brass-500 px-4 py-1.5 text-xs font-bold text-ink-950 hover:bg-brass-400 shadow-sm transition"
          >
            + {t(dict, "support.newTicket")}
          </Link>
        </div>
      </div>

      {/* Dakio Parity 109: Help Banner */}
      <div className="rounded-2xl border border-white/[0.12] bg-[#121915] p-6 text-zinc-100 shadow-xl backdrop-blur-xl">
        <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
          <span className="text-brass-400">✦</span>
          <span>{t(dict, "support.bannerTitle")}</span>
        </h2>
        <p className="mt-1.5 text-sm text-zinc-100 font-medium leading-relaxed">
          {t(dict, "support.bannerDesc")}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a
            href="mailto:support@ajax.app"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15 hover:border-brass-400/50 transition shadow-sm"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
            {t(dict, "support.emailSupport")}: support@ajax.app
          </a>
        </div>
      </div>

      {/* Dakio Parity 109: Support Access Card */}
      <div className="rounded-2xl border border-white/[0.1] bg-[#121915] p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-block h-3 w-3 rounded-full bg-emerald-400"></span>
            <div>
              <h3 className="text-sm font-bold text-white">
                {t(dict, "support.accessTitle")}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-200 font-medium">
                {t(dict, "support.accessDesc")}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-400">
            {t(dict, "support.accessActive")}
          </span>
        </div>
      </div>

      {/* New Ticket Form Modal / Collapsible Section */}
      {showNewModal && (
        <div className="rounded-2xl border border-brass-500/50 bg-[#121915] p-6 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <h3 className="text-base font-bold text-white tracking-tight">
              {t(dict, "support.create")}
            </h3>
            <Link
              href="/merchant/support"
              className="text-xs font-semibold text-zinc-400 hover:text-white"
            >
              ✕ {t(dict, "support.cancel")}
            </Link>
          </div>
          <form action={createTicket} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="subject"
                className="block text-xs font-semibold text-zinc-300"
              >
                {t(dict, "support.subject")}
              </label>
              <input
                id="subject"
                name="subject"
                type="text"
                required
                className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-sm text-white focus:outline-none focus:border-brass-500"
                placeholder={t(dict, "support.subject")}
              />
            </div>

            <div>
              <label
                htmlFor="category"
                className="block text-xs font-semibold text-zinc-300"
              >
                {t(dict, "support.category")}
              </label>
              <select
                id="category"
                name="category"
                className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-sm text-white focus:outline-none focus:border-brass-500 cursor-pointer"
              >
                <option value="general" className="bg-[#111815]">{t(dict, "support.catGeneral")}</option>
                <option value="billing" className="bg-[#111815]">{t(dict, "support.catBilling")}</option>
                <option value="booking" className="bg-[#111815]">{t(dict, "support.catBooking")}</option>
                <option value="technical" className="bg-[#111815]">
                  {t(dict, "support.catTechnical")}
                </option>
                <option value="sms" className="bg-[#111815]">{t(dict, "support.catSMS")}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="message"
                className="block text-xs font-semibold text-zinc-300"
              >
                {t(dict, "support.message")}
              </label>
              <textarea
                id="message"
                name="message"
                rows={4}
                required
                className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-sm text-white focus:outline-none focus:border-brass-500"
                placeholder={t(dict, "support.message")}
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href="/merchant/support"
                className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/[0.05]"
              >
                {t(dict, "support.cancel")}
              </Link>
              <button
                type="submit"
                className="inline-flex min-h-10 cursor-pointer items-center rounded-xl metallic-brass-btn px-5 text-xs font-bold text-ink-950 hover:bg-brass-400 shadow-sm transition"
              >
                {t(dict, "support.submit")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ticket List */}
      <div className="space-y-3">
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121915] p-12 text-center shadow-sm">
            <span className="mx-auto block text-3xl">🎫</span>
            <p className="mt-3 text-sm font-semibold text-zinc-200">
              {t(dict, "support.empty")}
            </p>
            <div className="mt-4">
              <Link
                href="/merchant/support?new=1"
                className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-brass-500 px-5 text-xs font-bold text-ink-950 hover:bg-brass-400 shadow-sm transition"
              >
                + {t(dict, "support.newTicket")}
              </Link>
            </div>
          </div>
        ) : (
          rows.map((ticket) => (
            <div
              key={ticket.id}
              className="rounded-2xl border border-white/[0.08] bg-[#121915] p-5 shadow-sm transition-colors hover:border-brass-500/30"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${ticket.status === "open"
                        ? "bg-warn-500/10 text-warn-500"
                        : ticket.status === "resolved"
                          ? "bg-ok-600/10 text-ok-600"
                          : "bg-ink-700/10 text-ink-700"
                      }`}
                  >
                    {ticket.status === "open"
                      ? t(dict, "support.statusOpen")
                      : ticket.status === "resolved"
                        ? t(dict, "support.statusResolved")
                        : t(dict, "support.statusClosed")}
                  </span>
                  <span className="rounded-md bg-paper-100 px-2 py-0.5 text-xs text-ink-700">
                    {ticket.category}
                  </span>
                </div>
                <span className="nums text-xs text-ink-700">
                  {new Date(ticket.created_at).toLocaleString(il)}
                </span>
              </div>

              <h4 className="mt-3 text-sm font-semibold text-ink-900">
                {ticket.subject}
              </h4>
              <p className="mt-1 whitespace-pre-line text-xs text-ink-800">
                {ticket.message}
              </p>
              {(ticketMessages.get(ticket.id) ?? []).map((message) => (
                <div key={message.id} className="mt-3 rounded-xl border border-brass-500/25 bg-brass-500/[0.07] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-brass-300">
                    Ajax Support · {new Date(message.created_at).toLocaleString(il)}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-5 text-zinc-100">{message.body}</p>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
