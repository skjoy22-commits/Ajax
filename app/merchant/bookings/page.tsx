import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canTransition } from "@/lib/bookings";
import { getLocale, getDict, t, intlLocale } from "@/lib/i18n";

async function getMerchant() {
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
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, merchant } = await getMerchant();
  const date = sp.date ?? dayStr(0);

  const { data: bookings } = await supabase
    .from("bookings")
    .select(
      "id, start_at, end_at, status, advance_due, customers(name, phone), services(name)"
    )
    .eq("merchant_id", merchant.id)
    .gte("start_at", date + "T00:00:00Z")
    .lt("start_at", date + "T23:59:59Z")
    .neq("status", "cancelled")
    .order("start_at");

  const rows = (bookings ?? []) as Array<{
    id: string;
    start_at: string;
    status: string;
    advance_due: string | number;
    customers: { name: string; phone: string }[] | null;
    services: { name: string }[] | null;
  }>;
  const total = rows.reduce((s, b) => s + Number(b.advance_due || 0), 0);
  const days = Array.from({ length: 7 }, (_, i) => dayStr(i));

  const locale = await getLocale();
  const dict = getDict(locale);
  const il = intlLocale(locale);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-ink-900">
          {t(dict, "bk.title")} — <span className="nums">{date}</span>
        </h1>
        <div className="flex gap-1.5">
          {days.map((d) => (
            <a
              key={d}
              href={`/merchant/bookings?date=${d}`}
              className={`nums inline-flex min-h-9 cursor-pointer items-center rounded-lg border px-2 text-xs ${
                d === date
                  ? "border-brass-500 bg-brass-100 text-ink-900"
                  : "border-line-200 bg-white text-ink-800 hover:bg-paper-100"
              }`}
            >
              {d.slice(5)}
            </a>
          ))}
        </div>
      </div>

      <p className="nums text-sm text-ink-800">
        {rows.length} {t(dict, "bk.count")} · {t(dict, "bk.advanceTotal")}
        {total.toLocaleString(il)}
      </p>

      {rows.length ? (
        <ul className="space-y-3">
          {rows.map((b) => {
            const cust = b.customers?.[0] ?? null;
            const svc = b.services?.[0] ?? null;
            return (
              <li
                key={b.id}
                className="rounded-2xl border border-line-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="nums font-semibold text-ink-900">
                      {new Date(b.start_at).toLocaleTimeString(il, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {" · "}
                      {svc?.name ?? "—"}
                    </p>
                    <p className="text-sm text-ink-800">
                      {cust?.name ?? "—"} ·{" "}
                      <span className="nums">{cust?.phone ?? ""}</span>
                    </p>
                    <p className="nums text-sm text-ink-800">
                      {t(dict, "dash.dueLabel")}{Number(b.advance_due)}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-sm ${
                      b.status === "done"
                        ? "bg-ok-500/10 text-ok-600"
                        : "bg-brass-100 text-ink-900"
                    }`}
                  >
                    {t(dict, `common.${b.status}`)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {canTransition(b.status, "done") ? (
                    <form action={moveBooking}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="to" value="done" />
                      <input type="hidden" name="from" value={b.status} />
                      <input type="hidden" name="date" value={date} />
                      <button className="min-h-11 cursor-pointer rounded-lg bg-ok-500 px-3 text-sm font-medium text-white hover:opacity-90">
                        {t(dict, "bk.doneBtn")}
                      </button>
                    </form>
                  ) : null}
                  {canTransition(b.status, "cancelled") ? (
                    <form action={moveBooking}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="to" value="cancelled" />
                      <input type="hidden" name="from" value={b.status} />
                      <input type="hidden" name="date" value={date} />
                      <button className="min-h-11 cursor-pointer rounded-lg border border-line-200 bg-white px-3 text-sm text-err-500 hover:bg-paper-100">
                        {t(dict, "bk.cancelBtn")}
                      </button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-line-200 bg-white p-6 text-sm text-ink-800">
          {t(dict, "bk.noDay")}
        </p>
      ) : null}
    </div>
  );
}