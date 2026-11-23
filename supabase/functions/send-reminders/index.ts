// Supabase Edge Function: send-reminders
// উদ্দেশ্য: ২৪ ঘণ্টা ও ২ ঘণ্টা আগের অ্যাপয়েন্টমেন্ট খুঁজে sms_queue-তে রিমাইন্ডার শিডিউল করা
// প্ল্যান-লিমিট: মার্চেন্টের মাসিক SMS কোটা (plans.sms) শেষ হলে নতুন রিমাইন্ডার কিউ হয় না।

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const now = new Date();

    // ২৪ ঘণ্টার উইন্ডো (২৩ থেকে ২৫ ঘণ্টা)
    const h24Start = new Date(now.getTime() + 23 * 60 * 60 * 1000).toISOString();
    const h24End = new Date(now.getTime() + 25 * 60 * 60 * 1000).toISOString();

    // ২ ঘণ্টার উইন্ডো (১.৫ থেকে ২.৫ ঘণ্টা)
    const h2Start = new Date(now.getTime() + 90 * 60 * 1000).toISOString();
    const h2End = new Date(now.getTime() + 150 * 60 * 1000).toISOString();

    // ২৪ ঘণ্টা রিমাইন্ডার পাওয়ার যোগ্য বুকিং
    const { data: bookings24 } = await supabase
      .from("bookings")
      .select("id, merchant_id, start_at, advance_due, merchants(name, slug), customers(name, phone)")
      .eq("status", "confirmed")
      .gte("start_at", h24Start)
      .lte("start_at", h24End);

    // ২ ঘণ্টা রিমাইন্ডার পাওয়ার যোগ্য বুকিং
    const { data: bookings2 } = await supabase
      .from("bookings")
      .select("id, merchant_id, start_at, advance_due, merchants(name, slug), customers(name, phone)")
      .eq("status", "confirmed")
      .gte("start_at", h2Start)
      .lte("start_at", h2End);

    // --- প্ল্যান-লিমিট: মার্চেন্ট প্রতি মাসিক SMS কোটা (ক্যাশসহ) ---
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const remainingCache = new Map<string, number>();
    const exhausted = new Set<string>();
    const remainingFor = async (merchantId: string): Promise<number> => {
      if (remainingCache.has(merchantId)) return remainingCache.get(merchantId)!;
      const { data: sub } = await supabase
        .from("subscriptions")
        .select("plan_id, plans(sms)")
        .eq("merchant_id", merchantId)
        .eq("status", "active")
        .eq("verified", true)
        .maybeSingle();
      const limit = sub?.plans && !Array.isArray(sub.plans)
        ? (sub.plans as { sms: number }).sms
        : 10; // সক্রিয় পেইড প্ল্যান না থাকলে ফ্রি-টিয়ার সীমা
      const { count } = await supabase
        .from("sms_queue")
        .select("id", { count: "exact", head: true })
        .eq("merchant_id", merchantId)
        .gte("send_at", monthStart);
      const remaining = Math.max(0, limit - (count ?? 0));
      remainingCache.set(merchantId, remaining);
      if (remaining <= 0) exhausted.add(merchantId);
      return remaining;
    };

    let queuedCount = 0;
    let quotaSkipped = 0;

    const processBookings = async (list: typeof bookings24, tag: string) => {
      for (const b of list ?? []) {
        const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
        const merch = Array.isArray(b.merchants) ? b.merchants[0] : b.merchants;
        if (!cust?.phone) continue;

        // প্ল্যান-লিমিট: কোটা শেষ হলে এই মার্চেন্টের নতুন রিমাইন্ডার কিউ হবে না
        if ((await remainingFor(b.merchant_id)) <= 0) {
          quotaSkipped++;
          continue;
        }

        // চেক: এই বুকিং ও ট্যাগের জন্য ইতোমধ্যে এসএমএস শিডিউল আছে কিনা
        const { data: existing } = await supabase
          .from("sms_queue")
          .select("id")
          .eq("booking_id", b.id)
          .like("body", `%${tag}%`)
          .maybeSingle();

        if (existing) continue;

        const timeStr = new Date(b.start_at).toLocaleTimeString("bn-BD", {
          hour: "2-digit",
          minute: "2-digit",
        });

        const body = `[${tag}] আসসালামু আলাইকুম ${cust.name}, ${merch?.name}-এ আপনার বুকিং ${timeStr} টায়। ডিউ: ৳${b.advance_due}। কনফার্ম/বাতিল: https://ajax.app/b/${merch?.slug}`;

        await supabase.from("sms_queue").insert({
          merchant_id: b.merchant_id,
          booking_id: b.id,
          to_phone: cust.phone,
          body,
          send_at: new Date().toISOString(),
          status: "pending",
          attempts: 0,
        });

        remainingCache.set(b.merchant_id, (remainingCache.get(b.merchant_id) ?? 1) - 1);
        queuedCount++;
      }
    };

    await processBookings(bookings24, "২৪ঘণ্টা রিমাইন্ডার");
    await processBookings(bookings2, "২ঘণ্টা রিমাইন্ডার");

    if (exhausted.size > 0) {
      for (const merchantId of exhausted) {
        await supabase.from("audit_log").insert({
          merchant_id: merchantId,
          actor: "system",
          action: "sms_quota_exhausted",
          meta: { skipped: quotaSkipped },
        });
      }
    }

    return new Response(
      JSON.stringify({ success: true, queued: queuedCount, quotaSkipped }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});