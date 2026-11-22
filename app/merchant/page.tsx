import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function MerchantHome() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug, mitra_paused")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");

  // আজকের তারিখ রেঞ্জ
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();

  // সমান্তরাল ফেচ: আজকের বুকিং, ডিউ, ডিসিশন, এনকোয়ারি, সাম্প্রতিক রসিদ
  const [
    { data: todayBookings },
    { data: confirmedBookings },
    { count: waitingDecisions },
    { count: newEnquiries },
    { data: recentReceipts },
  ] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, start_at, end_at, status, advance_due, services(name), customers(name, phone)")
      .eq("merchant_id", merchant.id)
      .gte("start_at", startOfDay)
      .lt("start_at", endOfDay)
      .neq("status", "cancelled")
      .order("start_at", { ascending: true }),

    supabase
      .from("bookings")
      .select("advance_due")
      .eq("merchant_id", merchant.id)
      .eq("status", "confirmed"),

    supabase
      .from("ai_decisions")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .eq("status", "waiting"),

    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", merchant.id)
      .eq("channel", "web_enquiry"),

    supabase
      .from("ai_receipts")
      .select("id, model, credits, action, created_at")
      .eq("merchant_id", merchant.id)
      .order("created_at", { ascending: false })
      .limit(3),
  ]);

  const totalAdvanceDue = (confirmedBookings ?? []).reduce(
    (acc, b) => acc + Number(b.advance_due || 0),
    0
  );

  const bookingLink = `https://ajax.app/b/${merchant.slug}`;
  const enquiryLink = `https://ajax.app/e/${merchant.slug}`;

  return (
    <div className="space-y-6">
      {/* হেডার ও দোকান পরিচিতি */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink-900">{merchant.name}</h1>
          <p className="text-sm text-ink-800">দৈনিক কাজের ওভারভিউ ও অবস্থা</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              merchant.mitra_paused ? "bg-err-500" : "bg-ok-500"
            }`}
          />
          <span className="text-xs font-medium text-ink-700">
            {merchant.mitra_paused ? "মিত্র স্থগিত (Paused)" : "মিত্র সক্রিয়"}
          </span>
        </div>
      </div>

      {/* চার-কার্ড মেট্রিক্স (CUJ 5) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-700">
            আজকের বুকিং
          </span>
          <p className="nums mt-2 text-3xl font-extrabold text-ink-900">
            {(todayBookings ?? []).length}
          </p>
          <a
            href="/merchant/bookings"
            className="mt-2 block text-xs font-medium text-brass-700 hover:underline"
          >
            ক্যালেন্ডার দেখুন →
          </a>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-700">
            মোট ডিউ / অগ্রিম
          </span>
          <p className="nums mt-2 text-3xl font-extrabold text-ink-900">
            ৳{totalAdvanceDue.toLocaleString("bn-BD")}
          </p>
          <span className="mt-2 block text-xs text-ink-700">কনফার্মড বুকিং থেকে</span>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-700">
            মিত্র ডিসিশন
          </span>
          <p className="nums mt-2 text-3xl font-extrabold text-ink-900">
            {waitingDecisions ?? 0}
          </p>
          <a
            href="/merchant/decisions"
            className="mt-2 block text-xs font-medium text-brass-700 hover:underline"
          >
            অনুমোদন দিন →
          </a>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-700">
            নতুন এনকোয়ারি
          </span>
          <p className="nums mt-2 text-3xl font-extrabold text-ink-900">
            {newEnquiries ?? 0}
          </p>
          <a
            href="/merchant/inbox"
            className="mt-2 block text-xs font-medium text-brass-700 hover:underline"
          >
            ইনবক্স খুলুন →
          </a>
        </div>
      </div>

      {/* বুকিং ও এনকোয়ারি লিংক বক্স */}
      <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-ink-900">আপনার পাবলিক লিংকসমূহ</h2>
        <p className="mt-1 text-sm text-ink-800">
          গ্রাহককে বুকিং বা বার্তার জন্য এই লিংকগুলো দিন।
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-paper-100 p-4">
            <span className="text-xs font-bold uppercase text-ink-700">বুকিং লিংক</span>
            <code className="nums mt-1 block truncate text-sm font-semibold text-ink-900">
              {bookingLink}
            </code>
            <div className="mt-3 flex items-center gap-2">
              <a
                href={`/merchant/qr?slug=${merchant.slug}`}
                className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-line-200 bg-white px-3 text-xs font-medium text-ink-900 hover:bg-paper-100"
              >
                QR কোড (PNG)
              </a>
              <a
                href={bookingLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center text-xs font-medium text-brass-700 hover:underline"
              >
                প্রিভিউ দেখুন ↗
              </a>
            </div>
          </div>

          <div className="rounded-xl bg-paper-100 p-4">
            <span className="text-xs font-bold uppercase text-ink-700">যোগাযোগ ও এনকোয়ারি ফর্ম</span>
            <code className="nums mt-1 block truncate text-sm font-semibold text-ink-900">
              {enquiryLink}
            </code>
            <div className="mt-3">
              <a
                href={enquiryLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center text-xs font-medium text-brass-700 hover:underline"
              >
                প্রিভিউ দেখুন ↗
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* আজকের বুকিং তালিকা */}
      <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink-900">আজকের সূচি</h2>
          <a
            href="/merchant/bookings"
            className="text-xs font-medium text-brass-700 hover:underline"
          >
            সব দেখুন →
          </a>
        </div>

        {todayBookings && todayBookings.length > 0 ? (
          <ul className="mt-4 divide-y divide-line-200">
            {todayBookings.map((b) => {
              const svc = Array.isArray(b.services) ? b.services[0] : b.services;
              const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
              const timeStr = new Date(b.start_at).toLocaleTimeString("bn-BD", {
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <li key={b.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-medium text-ink-900">{cust?.name ?? "গ্রাহক"}</p>
                    <p className="text-xs text-ink-700">
                      {svc?.name} · <span className="nums">{cust?.phone}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="nums rounded-lg bg-paper-100 px-2 py-1 text-xs font-semibold text-ink-900">
                      {timeStr}
                    </span>
                    <p className="nums mt-1 text-xs text-ink-700">
                      ডিউ: ৳{Number(b.advance_due).toLocaleString("bn-BD")}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-ink-800">আজকে কোনো বুকিং নেই।</p>
        )}
      </section>

      {/* মিত্রের সাম্প্রতিক কাজ ও অডিট রসিদ */}
      {recentReceipts && recentReceipts.length > 0 ? (
        <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-ink-900">মিত্র অডিট রসিদ (AI Activity)</h2>
          <ul className="mt-3 divide-y divide-line-200 text-sm">
            {recentReceipts.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-medium text-ink-900 capitalize">
                    {r.action || "চ্যাট রিপ্লাই"}
                  </span>
                  <span className="text-xs text-ink-700 block">মডেল: {r.model}</span>
                </div>
                <div className="text-right">
                  <span className="nums font-mono text-xs font-semibold text-ok-600">
                    -{r.credits} ক্রেডিট
                  </span>
                  <span className="nums block text-[10px] text-ink-700">
                    {new Date(r.created_at).toLocaleTimeString("bn-BD")}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
