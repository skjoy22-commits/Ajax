// Supabase Edge Function: send-reminders
// উদ্দেশ্য: ২৪ ঘণ্টা ও ২ ঘণ্টা আগের অ্যাপয়েন্টমেন্ট খুঁজে sms_queue-তে রিমাইন্ডার শিডিউল করা
// প্ল্যান-লিমিট: মার্চেন্টের মাসিক SMS কোটা (plans.sms) শেষ হলে নতুন রিমাইন্ডার কিউ হয় না।

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function constantTimeEqual(supplied: string, expected: string): boolean {
  let diff = supplied.length ^ expected.length;
  const length = Math.max(supplied.length, expected.length);
  for (let i = 0; i < length; i++) {
    diff |= (supplied.charCodeAt(i) || 0) ^ (expected.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function requireCronSecret(req: Request): Response | null {
  const expected = Deno.env.get("AJAX_CRON_SECRET");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!expected && !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Cron is not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const supplied = req.headers.get("x-cron-secret") || "";
  const authorization = req.headers.get("authorization") || "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7)
    : "";
  const authorized =
    Boolean(expected && constantTimeEqual(supplied, expected)) ||
    Boolean(serviceRoleKey && constantTimeEqual(bearer, serviceRoleKey));
  if (!authorized) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  return null;
}

Deno.serve(async (req) => {
  const cronError = requireCronSecret(req);
  if (cronError) return cronError;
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

    // --- Canonical entitlement: expired/pending plans never grant SMS quota ---
    const remainingCache = new Map<string, number>();
    const exhausted = new Set<string>();
    const remainingFor = async (merchantId: string): Promise<number> => {
      if (remainingCache.has(merchantId)) return remainingCache.get(merchantId)!;
      const { data: entitlement } = await supabase.rpc("get_merchant_entitlement", {
        p_merchant_id: merchantId,
      });
      const limit = Number(entitlement?.sms ?? 0);
      const periodStart = entitlement?.period_start || new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const { count } = await supabase
        .from("sms_queue")
        .select("id", { count: "exact", head: true })
        .eq("merchant_id", merchantId)
        .gte("send_at", periodStart);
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

        const { error: insertError } = await supabase.from("sms_queue").insert({
          merchant_id: b.merchant_id,
          booking_id: b.id,
          to_phone: cust.phone,
          body,
          send_at: new Date().toISOString(),
          status: "pending",
          attempts: 0,
          dedupe_key: `reminder:${b.id}:${tag}`,
        });
        if (insertError) continue;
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
  } catch {
    return new Response(
      JSON.stringify({ error: "Reminder job failed" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});