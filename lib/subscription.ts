export const PLAN_IDS = ["free", "growth", "business"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface PlanRow {
  id: string;
  price_bdt: number | string;
  credits: number;
  sms: number;
  max_channels: number;
}

export interface SubscriptionRow {
  id?: string;
  merchant_id?: string;
  plan_id: string;
  status: string;
  verified: boolean | null;
  started_at?: string | null;
  expires_at: string | null;
  trx_id?: string | null;
  submitted_at?: string | null;
  amount_bdt?: number | string | null;
  payment_method?: string | null;
  cancel_at_period_end?: boolean | null;
  scheduled_plan_id?: string | null;
}

export interface Entitlement {
  planId: PlanId;
  isPaid: boolean;
  priceBdt: number;
  credits: number;
  sms: number;
  maxChannels: number;
  expiresAt: string | null;
  daysLeft: number | null;
  cancelAtPeriodEnd: boolean;
  scheduledPlanId: PlanId | null;
}

const RANK: Record<PlanId, number> = { free: 0, growth: 1, business: 2 };

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value);
}

export function planRank(planId: string | null | undefined): number {
  return isPlanId(planId) ? RANK[planId] : -1;
}

export function isPaidPlan(planId: string | null | undefined): boolean {
  return planId === "growth" || planId === "business";
}

function time(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  return new Date(value).getTime();
}

/** The only subscription that grants paid entitlement right now. */
export function getCurrentSubscription<T extends SubscriptionRow>(
  rows: readonly T[] | null | undefined,
  now: Date = new Date()
): T | null {
  const nowMs = now.getTime();
  return (
    [...(rows ?? [])]
      .filter(
        (row) =>
          isPaidPlan(row.plan_id) &&
          row.status === "active" &&
          row.verified === true &&
          Number.isFinite(time(row.expires_at)) &&
          time(row.expires_at) > nowMs
      )
      .sort((a, b) => {
        const rankDiff = planRank(b.plan_id) - planRank(a.plan_id);
        if (rankDiff !== 0) return rankDiff;
        return time(b.expires_at) - time(a.expires_at);
      })[0] ?? null
  );
}

export function getPendingSubscription<T extends SubscriptionRow>(
  rows: readonly T[] | null | undefined
): T | null {
  return (
    [...(rows ?? [])]
      .filter((row) => row.status === "pending" && isPaidPlan(row.plan_id))
      .sort(
        (a, b) =>
          time(b.submitted_at ?? b.started_at) -
          time(a.submitted_at ?? a.started_at)
      )[0] ?? null
  );
}

export function deriveEntitlement(
  plans: readonly PlanRow[] | null | undefined,
  subscriptions: readonly SubscriptionRow[] | null | undefined,
  now: Date = new Date()
): Entitlement {
  const current = getCurrentSubscription(subscriptions, now);
  const planId: PlanId = current && isPlanId(current.plan_id) ? current.plan_id : "free";
  const plan = (plans ?? []).find((row) => row.id === planId);
  const expiresAt = current?.expires_at ?? null;
  const expiryMs = time(expiresAt);
  return {
    planId,
    isPaid: isPaidPlan(planId),
    priceBdt: Number(plan?.price_bdt ?? 0),
    credits: Number(plan?.credits ?? 0),
    sms: Number(plan?.sms ?? 0),
    maxChannels: Number(plan?.max_channels ?? 1),
    expiresAt,
    daysLeft: Number.isFinite(expiryMs)
      ? Math.max(0, Math.ceil((expiryMs - now.getTime()) / 86_400_000))
      : null,
    cancelAtPeriodEnd: Boolean(current?.cancel_at_period_end),
    scheduledPlanId: isPlanId(current?.scheduled_plan_id)
      ? current.scheduled_plan_id
      : null,
  };
}

export type PlanChangeKind =
  | "upgrade"
  | "renew"
  | "downgrade_at_period_end"
  | "cancel_at_period_end"
  | "current"
  | "invalid";

export function classifyPlanChange(current: PlanId, target: unknown): PlanChangeKind {
  if (!isPlanId(target)) return "invalid";
  if (target === current) return current === "free" ? "current" : "renew";
  if (planRank(target) > planRank(current)) return "upgrade";
  if (target === "free") return "cancel_at_period_end";
  return "downgrade_at_period_end";
}

/**
 * Paid period starts at approval/activation. Renewing the same plan stacks
 * from the current expiry; an immediate upgrade starts a fresh 30-day period
 * at approval (no hidden proration promise).
 */
export function calculatePaidPeriod(input: {
  approvedAt: Date;
  currentPlanId: PlanId;
  targetPlanId: PlanId;
  currentExpiresAt?: string | null;
  durationDays?: number;
}): { startsAt: Date; expiresAt: Date } {
  const durationMs = (input.durationDays ?? 30) * 86_400_000;
  const currentExpiryMs = time(input.currentExpiresAt);
  const startsAt =
    input.currentPlanId === input.targetPlanId &&
    Number.isFinite(currentExpiryMs) &&
    currentExpiryMs > input.approvedAt.getTime()
      ? new Date(currentExpiryMs)
      : new Date(input.approvedAt);
  return { startsAt, expiresAt: new Date(startsAt.getTime() + durationMs) };
}

export function normalizeTrxId(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase().replace(/[\s-]/g, "") : "";
}

export function isValidTrxId(value: unknown): boolean {
  return /^[A-Z0-9]{6,32}$/.test(normalizeTrxId(value));
}

/**
 * Payment/upgrade kill switch. Default OFF: only the exact server-side value
 * AJAX_PAYMENTS_ENABLED=true enables payment submission or activation.
 * Never expose this as NEXT_PUBLIC_*; the server passes only a boolean to UI.
 */
export function arePaymentsEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.AJAX_PAYMENTS_ENABLED?.trim().toLowerCase() === "true";
}

export interface ManualPaymentConfig {
  method: "bKash" | "Nagad";
  number: string;
}

/** Never instruct a merchant to pay a placeholder number. */
export function getManualPaymentConfig(
  env: Record<string, string | undefined> = process.env
): ManualPaymentConfig | null {
  if (!arePaymentsEnabled(env)) return null;
  const candidates: Array<[ManualPaymentConfig["method"], string | undefined]> = [
    ["bKash", env.AJAX_BKASH_MERCHANT_NUMBER],
    ["Nagad", env.AJAX_NAGAD_MERCHANT_NUMBER],
  ];
  for (const [method, raw] of candidates) {
    const number = (raw ?? "").replace(/[\s-]/g, "");
    if (/^01[3-9]\d{8}$/.test(number) && !/^01X+$/i.test(number)) {
      return { method, number };
    }
  }
  return null;
}
