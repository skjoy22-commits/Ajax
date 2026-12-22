import { describe, expect, it } from "vitest";
import {
  calculatePaidPeriod,
  classifyPlanChange,
  deriveEntitlement,
  getCurrentSubscription,
  arePaymentsEnabled,
  getManualPaymentConfig,
  getPendingSubscription,
  isValidTrxId,
  normalizeTrxId,
  type PlanRow,
  type SubscriptionRow,
} from "@/lib/subscription";

const plans: PlanRow[] = [
  { id: "free", price_bdt: 0, credits: 300, sms: 0, max_channels: 1 },
  { id: "growth", price_bdt: 1990, credits: 7500, sms: 300, max_channels: 3 },
  { id: "business", price_bdt: 4990, credits: 25000, sms: 1000, max_channels: 5 },
];
const now = new Date("2026-12-22T00:00:00.000Z");

function sub(partial: Partial<SubscriptionRow>): SubscriptionRow {
  return {
    plan_id: "growth",
    status: "active",
    verified: true,
    started_at: "2026-12-01T00:00:00.000Z",
    expires_at: "2026-12-31T00:00:00.000Z",
    ...partial,
  };
}

describe("subscription entitlement", () => {
  it("treats expired and pending paid rows as Free", () => {
    const rows = [
      sub({ expires_at: "2026-12-21T00:00:00.000Z" }),
      sub({ plan_id: "business", status: "pending", verified: false }),
    ];
    expect(getCurrentSubscription(rows, now)).toBeNull();
    expect(deriveEntitlement(plans, rows, now).planId).toBe("free");
    expect(getPendingSubscription(rows)?.plan_id).toBe("business");
  });

  it("selects the highest unexpired verified plan", () => {
    const rows = [sub({}), sub({ plan_id: "business" })];
    const entitlement = deriveEntitlement(plans, rows, now);
    expect(entitlement.planId).toBe("business");
    expect(entitlement.credits).toBe(25000);
    expect(entitlement.daysLeft).toBe(9);
  });

  it("classifies natural SaaS plan changes", () => {
    expect(classifyPlanChange("free", "growth")).toBe("upgrade");
    expect(classifyPlanChange("growth", "business")).toBe("upgrade");
    expect(classifyPlanChange("growth", "growth")).toBe("renew");
    expect(classifyPlanChange("business", "growth")).toBe("downgrade_at_period_end");
    expect(classifyPlanChange("growth", "free")).toBe("cancel_at_period_end");
    expect(classifyPlanChange("free", "enterprise")).toBe("invalid");
  });

  it("starts upgrade at approval and stacks renewal from expiry", () => {
    const upgrade = calculatePaidPeriod({
      approvedAt: now,
      currentPlanId: "growth",
      targetPlanId: "business",
      currentExpiresAt: "2026-12-31T00:00:00.000Z",
    });
    expect(upgrade.startsAt.toISOString()).toBe(now.toISOString());
    expect(upgrade.expiresAt.toISOString()).toBe("2027-01-21T00:00:00.000Z");

    const renew = calculatePaidPeriod({
      approvedAt: now,
      currentPlanId: "growth",
      targetPlanId: "growth",
      currentExpiresAt: "2026-12-31T00:00:00.000Z",
    });
    expect(renew.startsAt.toISOString()).toBe("2026-12-31T00:00:00.000Z");
    expect(renew.expiresAt.toISOString()).toBe("2027-01-30T00:00:00.000Z");
  });

  it("normalizes and validates transaction IDs", () => {
    expect(normalizeTrxId(" bl92-a4kq98 ")).toBe("BL92A4KQ98");
    expect(isValidTrxId("BL92A4KQ98")).toBe(true);
    expect(isValidTrxId("short")).toBe(false);
    expect(isValidTrxId("bad/trx/id")).toBe(false);
  });

  it("keeps payments off unless explicitly enabled", () => {
    expect(arePaymentsEnabled({})).toBe(false);
    expect(arePaymentsEnabled({ AJAX_PAYMENTS_ENABLED: "false" })).toBe(false);
    expect(arePaymentsEnabled({ AJAX_PAYMENTS_ENABLED: "1" })).toBe(false);
    expect(arePaymentsEnabled({ AJAX_PAYMENTS_ENABLED: "yes" })).toBe(false);
    expect(arePaymentsEnabled({ AJAX_PAYMENTS_ENABLED: " true " })).toBe(true);
    expect(arePaymentsEnabled({ AJAX_PAYMENTS_ENABLED: "TRUE" })).toBe(true);
  });

  it("refuses placeholder numbers and hides payment config while payments are off", () => {
    expect(getManualPaymentConfig({
      AJAX_PAYMENTS_ENABLED: "true",
      AJAX_BKASH_MERCHANT_NUMBER: "01XXXXXXXXX",
    })).toBeNull();
    expect(getManualPaymentConfig({ AJAX_BKASH_MERCHANT_NUMBER: "01712-345678" })).toBeNull();
    expect(getManualPaymentConfig({
      AJAX_PAYMENTS_ENABLED: "true",
      AJAX_BKASH_MERCHANT_NUMBER: "01712-345678",
    })).toEqual({
      method: "bKash",
      number: "01712345678",
    });
  });
});
