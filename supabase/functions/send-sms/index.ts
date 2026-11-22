// Supabase Edge Function: send-sms
// উদ্দেশ্য: sms_queue টেবিল থেকে পেন্ডিং মেসেজ প্রসেস করা ও ব্যাকঅফ রিট্রাই নিয়ন্ত্রণ

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const smsApiKey = Deno.env.get("SMS_API_KEY");
    const smsSenderId = Deno.env.get("SMS_SENDER_ID");
    const smsEndpoint = Deno.env.get("SMS_ENDPOINT") || "https://api.smsnet24.com/send";

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const nowIso = new Date().toISOString();

    // সর্বোচ্চ ১০টি পেন্ডিং মেসেজ তুলি
    const { data: queue, error } = await supabase
      .from("sms_queue")
      .select("id, to_phone, body, attempts")
      .eq("status", "pending")
      .lte("send_at", nowIso)
      .limit(10);

    if (error || !queue?.length) {
      return new Response(JSON.stringify({ processed: 0 }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    let sentCount = 0;
    let failedCount = 0;

    for (const item of queue) {
      let isSuccess = false;

      if (smsApiKey && smsSenderId) {
        try {
          const res = await fetch(smsEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              api_key: smsApiKey,
              sender_id: smsSenderId,
              number: item.to_phone,
              message: item.body,
            }),
          });
          isSuccess = res.ok;
        } catch {
          isSuccess = false;
        }
      } else {
        // মক মোড (লগ ও সাকসেস)
        console.log(`[MOCK GATEWAY] Sent to ${item.to_phone}: ${item.body}`);
        isSuccess = true;
      }

      if (isSuccess) {
        await supabase
          .from("sms_queue")
          .update({ status: "sent", attempts: item.attempts + 1 })
          .eq("id", item.id);
        sentCount++;
      } else {
        const nextAttempts = item.attempts + 1;
        const nextStatus = nextAttempts >= 3 ? "failed" : "pending";
        // এক্সপোনেনশিয়াল ব্যাকঅফ: ৫ মিনিট, ১৫ মিনিট
        const delayMins = nextAttempts === 1 ? 5 : 15;
        const nextSendAt = new Date(Date.now() + delayMins * 60 * 1000).toISOString();

        await supabase
          .from("sms_queue")
          .update({
            status: nextStatus,
            attempts: nextAttempts,
            send_at: nextSendAt,
          })
          .eq("id", item.id);
        failedCount++;
      }
    }

    return new Response(
      JSON.stringify({ processed: queue.length, sent: sentCount, failed: failedCount }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
