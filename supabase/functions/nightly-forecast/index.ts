// Supabase Edge Function: nightly-forecast
// উদ্দেশ্য: প্রতি রাতে মার্চেন্টদের AI ক্রেডিট বার্ন বিশ্লেষণ করে শেষ হওয়ার পূর্বাভাস তৈরি করা

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // সব সক্রিয় মার্চেন্ট
    const { data: merchants } = await supabase.from("merchants").select("id, name");

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const reports: Array<{ merchant_id: string; burn_per_day: number; forecast: string }> = [];

    for (const m of merchants ?? []) {
      // গত ৭ দিনের ক্রেডিট ব্যবহার
      const { data: receipts } = await supabase
        .from("ai_receipts")
        .select("credits")
        .eq("merchant_id", m.id)
        .gte("created_at", sevenDaysAgo);

      const totalCreditsUsed = (receipts ?? []).reduce(
        (acc, r) => acc + Number(r.credits || 0),
        0
      );
      const burnPerDay = totalCreditsUsed / 7;

      // সক্রিয় সাবস্ক্রিপশন প্ল্যানের ক্রেডিট লিমিট
      const { data: sub } = await supabase
        .from("subscriptions")
        .select("plan_id, plans(credits)")
        .eq("merchant_id", m.id)
        .eq("status", "active")
        .maybeSingle();

      const planCredits = sub?.plans && !Array.isArray(sub.plans) ? (sub.plans as { credits: number }).credits : 300;
      const remainingCredits = Math.max(0, planCredits - totalCreditsUsed);

      let forecastText = "ক্রেডিট পর্যাপ্ত আছে";
      if (burnPerDay > 0) {
        const daysLeft = Math.floor(remainingCredits / burnPerDay);
        const endDate = new Date(Date.now() + daysLeft * 24 * 60 * 60 * 1000);
        forecastText = `বর্তমান ব্যবহারে ${endDate.toLocaleDateString("bn-BD")} তারিখে ক্রেডিট শেষ হতে পারে।`;
      }

      await supabase.from("audit_log").insert({
        merchant_id: m.id,
        actor: "system",
        action: "credit_forecast",
        meta: {
          burn_per_day: burnPerDay,
          remaining: remainingCredits,
          forecast: forecastText,
        },
      });

      reports.push({
        merchant_id: m.id,
        burn_per_day: burnPerDay,
        forecast: forecastText,
      });
    }

    return new Response(JSON.stringify({ success: true, evaluated: reports.length }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
