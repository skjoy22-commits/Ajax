import type { SupabaseClient } from "@supabase/supabase-js";

export interface BurnForecast {
  dailyAvg: number;
  daysRemaining: number | null;
  projectedRunoutDate: string | null;
  status: "healthy" | "warning" | "critical";
}

export interface CreditSummary {
  balance: number;
  monthlyCap: number;
  usedLast7Days: number;
  forecast: BurnForecast;
}

/**
 * Computes credit burn-rate and projected runout date from recent usage.
 * Surfaces transparent cost forecasting that Dakio lacks.
 */
export function calculateBurnForecast(
  balance: number,
  usageCreditsLast7Days: number,
  now: Date = new Date()
): BurnForecast {
  const safeBalance = Math.max(0, balance);
  const dailyAvg = Math.round((Math.max(0, usageCreditsLast7Days) / 7) * 10) / 10;

  if (safeBalance === 0) {
    return {
      dailyAvg,
      daysRemaining: 0,
      projectedRunoutDate: now.toISOString().slice(0, 10),
      status: "critical",
    };
  }

  if (dailyAvg <= 0) {
    return {
      dailyAvg: 0,
      daysRemaining: null,
      projectedRunoutDate: null,
      status: safeBalance < 50 ? "warning" : "healthy",
    };
  }

  const daysRemaining = Math.floor(safeBalance / dailyAvg);
  const runout = new Date(now.getTime() + daysRemaining * 24 * 60 * 60 * 1000);
  const status: BurnForecast["status"] =
    daysRemaining <= 3 || safeBalance < 50
      ? "critical"
      : daysRemaining <= 10 || safeBalance < 150
      ? "warning"
      : "healthy";

  return {
    dailyAvg,
    daysRemaining,
    projectedRunoutDate: runout.toISOString().slice(0, 10),
    status,
  };
}

export async function getMerchantCreditSummary(
  supabase: SupabaseClient,
  merchantId: string
): Promise<CreditSummary> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: merchant }, { data: usageRows }] = await Promise.all([
    supabase
      .from("merchants")
      .select("credit_balance, monthly_credit_cap")
      .eq("id", merchantId)
      .maybeSingle(),
    supabase
      .from("mitra_usage")
      .select("credits")
      .eq("merchant_id", merchantId)
      .gte("created_at", sevenDaysAgo),
  ]);

  const balance = merchant?.credit_balance ?? 500;
  const monthlyCap = merchant?.monthly_credit_cap ?? 1000;
  const usedLast7Days = (usageRows ?? []).reduce(
    (sum, row) => sum + (Number(row.credits) || 0),
    0
  );

  return {
    balance,
    monthlyCap,
    usedLast7Days,
    forecast: calculateBurnForecast(balance, usedLast7Days),
  };
}

export async function recordMitraUsage(
  supabase: SupabaseClient,
  input: {
    merchantId: string;
    feature: string;
    credits: number;
    model?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<{ ok: boolean; balance: number; error?: string }> {
  const credits = Math.max(1, Math.round(input.credits));
  if (!Number.isFinite(credits) || credits > 1000) {
    return { ok: false, balance: 0, error: "Invalid credit amount" };
  }

  // Atomic in Postgres: balance check, deduction, and usage ledger insert
  // happen in one transaction, so concurrent AI calls cannot double-spend.
  const { data, error } = await supabase.rpc("spend_mitra_credits", {
    p_merchant_id: input.merchantId,
    p_feature: input.feature.slice(0, 80),
    p_credits: credits,
    p_model: (input.model ?? "unknown").slice(0, 120),
    p_metadata: input.metadata ?? {},
  });

  if (error) {
    return { ok: false, balance: 0, error: "Credit service unavailable" };
  }
  const result = data as { ok?: boolean; balance?: number; error?: string } | null;
  return {
    ok: Boolean(result?.ok),
    balance: Number(result?.balance ?? 0),
    error: result?.error,
  };
}
