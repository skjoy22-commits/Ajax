import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canTransition } from "@/lib/bookings";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const merchant = await getActiveMerchant(supabase, user.email.toLowerCase());
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

async function moveBooking(formData: FormData) {
  "use server";
  const { supabase, merchant } = await getMerchant();
  const id = String(formData.get("id") || "");
  const to = String(formData.get("to") || "");
  const from = String(formData.get("from") || "");
  const date = String(formData.get("date") || "");
  if (!canTransition(from, to)) return;
  await supabase
    .from("bookings")
    .update({ status: to })
    .eq("id", id)
    .eq("merchant_id", merchant.id);
  revalidatePath("/merchant/bookings");
  revalidatePath(`/merchant/bookings?date=${date}`);
}

function dayStr(offset: number) {
  // Asia/Dhaka calendar day (UTC+6, no DST)
  return new Date(Date.now() + 6 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
}

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, merchant } = await getMerchant();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : dayStr(0);
  const statusFilter = ["pending", "confirmed", "done", "no_show"].includes(sp.status ?? "") ? sp.status : undefined;
  const dayStartUtc = new Date(`${date}T00:00:00+06:00`);
  const dayEndUtc = new Date(dayStartUtc.getTime() + 86400000);

  const [{ data: bookings }, { data: noShowRows }] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        "id, customer_id, start_at, end_at, status, advance_due, customers(name, phone), services(name, name_en, name_bn)"
      )
      .eq("merchant_id", merchant.id)
      .gte("start_at", dayStartUtc.toISOString())
      .lt("start_at", dayEndUtc.toISOString())
      .neq("status", "cancelled")
      .order("start_at"),
    supabase
      .from("bookings")
      .select("customer_id")
      .eq("merchant_id", merchant.id)
      .eq("status", "no_show"),
  ]);

  const noShowCounts = new Map<string, number>();
  for (const r of noShowRows ?? []) {
    if (r.customer_id) {
      noShowCounts.set(r.customer_id, (noShowCounts.get(r.customer_id) ?? 0) + 1);
    }
  }

  const rows = (bookings ?? []) as Array<{
    id: string;
    customer_id: string;
    start_at: string;
    status: string;
    advance_due: string | number;
    customers: { name: string; phone: string }[] | null;
    services: { name: string; name_en?: string | null; name_bn?: string | null }[] | null;
  }>;
  const visibleRows = statusFilter ? rows.filter((r) => r.status === statusFilter) : rows;
  const total = rows.reduce((s, b) => s + Number(b.advance_due || 0), 0);
  const days = Array.from({ length: 7 }, (_, i) => dayStr(i));

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);
  // Industry (vertical) vocabulary
  const vl = getVerticalLabels(merchant.business_type, locale);
  const svcName = (s: { name: string; name_en?: string | null; name_bn?: string | null } | null | undefined) =>
    s ? (locale === "bn" ? s.name_bn || s.name : s.name_en || s.name) : vl.service;

  return (
    <div className="space-y-6 text-zinc-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            {vl.bookingPlural}
          </h1>
          <p className="text-xs text-zinc-300 mt-0.5">
            Active date: <span className="nums font-bold text-white">{date}</span> · {visibleRows.length} {vl.countLabel} · Total Advance: <span className="font-bold text-brass-400 font-mono">৳{total.toLocaleString(il)}</span>
          </p>
        </div>
        {/* Dakio 7-day pill strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {days.map((d) => {
            const isSelected = d === date;
            return (
              <a
                key={d}
                href={`/merchant/bookings?date=${d}`}
                className={`nums inline-flex flex-col items-center justify-center min-w-[54px] py-1.5 px-2 rounded-xl text-xs font-semibold transition-all ${isSelected
                    ? "bg-brass-500 text-ink-950 shadow-md shadow-brass-500/20 border border-brass-400 font-black"
                    : "border border-white/10 bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10"
                  }`}
              >
                <span className={`text-[10px] uppercase font-bold ${isSelected ? "text-ink-950/80" : "text-zinc-400"}`}>
                  {new Date(d).toLocaleDateString("en-US", { weekday: "short" })}
                </span>
                <span className="font-bold font-mono">{d.slice(8)}</span>
              </a>
            );
          })}
        </div>
      </div>

      {visibleRows.length ? (
        <div className="space-y-3">
          {visibleRows.map((b) => {
            const custRaw = b.customers as any;
            const cust = Array.isArray(custRaw) ? custRaw[0] : custRaw;
            const svcRaw = b.services as any;
            const svc = Array.isArray(svcRaw) ? svcRaw[0] : svcRaw;
            return (
              <div
                key={b.id}
                className="rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-5 shadow-sm hover:border-brass-500/40 transition-colors flex flex-col md:flex-row md:items-center md:justify-between gap-4 backdrop-blur-md"
              >
                <div className="flex items-start gap-4">
                  <div className="rounded-xl bg-[#080C0B] border border-white/10 text-brass-400 p-2.5 text-center min-w-[64px] shrink-0 shadow-inner">
                    <span className="nums block text-sm font-black leading-none font-mono">
                      {new Date(b.start_at).toLocaleTimeString(il, { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-base">{svcName(svc)}</span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${b.status === "done"
                            ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                            : b.status === "confirmed"
                              ? "bg-blue-500/15 text-blue-400 border border-blue-500/30"
                              : b.status === "no_show"
                                ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                : "bg-white/10 text-zinc-300 border border-white/10"
                          }`}
                      >
                        {t(dict, `common.${b.status}`)}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 mt-1.5 font-medium flex flex-wrap items-center gap-1.5">
                      <span className="text-zinc-400 font-semibold">{vl.customer}:</span>
                      <span className="font-bold text-white text-sm">{cust?.name ?? "—"}</span>
                      {cust?.phone ? <span className="nums font-mono text-zinc-300">· {cust.phone}</span> : null}
                      {(noShowCounts.get(b.customer_id) ?? 0) > 0 && (
                        <span className="rounded-full bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          ⚠ No-Show Risk ({noShowCounts.get(b.customer_id)}x)
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-zinc-300 mt-1 font-medium flex items-center gap-1.5">
                      <span className="text-zinc-400 font-semibold">{t(dict, "dash.dueLabel") || "Due:"}</span>
                      <span className="font-bold text-brass-400 text-sm font-mono">৳{Number(b.advance_due || 0).toLocaleString(il)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-white/[0.08]">
                  {canTransition(b.status, "done") ? (
                    <form action={moveBooking}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="to" value="done" />
                      <input type="hidden" name="from" value={b.status} />
                      <input type="hidden" name="date" value={date} />
                      <button className="min-h-9 cursor-pointer rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 text-xs font-bold text-ink-950 shadow-sm transition-colors">
                        {t(dict, "bk.doneBtn")}
                      </button>
                    </form>
                  ) : null}
                  {canTransition(b.status, "no_show") ? (
                    <form action={moveBooking}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="to" value="no_show" />
                      <input type="hidden" name="from" value={b.status} />
                      <input type="hidden" name="date" value={date} />
                      <button className="min-h-9 cursor-pointer rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 text-xs font-semibold text-rose-300 transition-colors">
                        {t(dict, "bk.noShowBtn")}
                      </button>
                    </form>
                  ) : null}
                  {canTransition(b.status, "cancelled") ? (
                    <form action={moveBooking}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="to" value="cancelled" />
                      <input type="hidden" name="from" value={b.status} />
                      <input type="hidden" name="date" value={date} />
                      <button className="min-h-9 cursor-pointer rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-3 text-xs font-semibold text-zinc-400 hover:text-white transition-colors">
                        {t(dict, "bk.cancelBtn")}
                      </button>
                    </form>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {visibleRows.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121915] p-12 text-center text-zinc-300 shadow-sm">
          <p className="text-sm">{vl.noBookingsDay}</p>
        </div>
      ) : null}
    </div>
  );
}