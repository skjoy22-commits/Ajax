// Supabase Edge Function: nightly-forecast
// উদ্দেশ্য: প্রতি রাতে মার্চেন্টদের AI ক্রেডিট বার্ন বিশ্লেষণ করে শেষ হওয়ার পূর্বাভাস তৈরি করা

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

    // সব সক্রিয় মার্চেন্ট
    const { data: merchants } = await supabase.from("merchants").select("id, name, credit_balance");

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

      const { data: entitlement } = await supabase.rpc("get_merchant_entitlement", {
        p_merchant_id: m.id,
      });
      void entitlement;
      const remainingCredits = Math.max(0, Number(m.credit_balance ?? 0));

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
  } catch {
    return new Response(
      JSON.stringify({ error: "Forecast job failed" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
