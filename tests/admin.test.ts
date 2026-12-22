import { describe, expect, it } from "vitest";
import {
  activationStage, canPerform, maskEmail, maskPhone, maskTrxId,
  merchantRiskFlags, orderRiskChecks, safeAdminReturnPath,
  type AdminMerchant, type AdminOrder,
} from "@/lib/admin";

const merchant: AdminMerchant = {
  id: "m1", name: "Shop", slug: "shop", business_type: "salon",
  owner_email: "owner@example.com", created_at: "2026-11-01T00:00:00Z",
  credit_balance: 10, monthly_credit_cap: 300, mitra_paused: false,
  admin_status: "active", suspended_reason: null, tags: [], plan_id: "free",
  subscription_status: null, subscription_expires_at: null, services_count: 0,
  hours_count: 0, customers_count: 0, bookings_count: 0, bookings_30d: 0,
  enquiries_count: 0, open_tickets: 1, ai_credits_30d: 0, sms_30d: 0,
  last_booking_at: null, last_enquiry_at: null,
};

const order: AdminOrder = {
  id: "o1", merchant_id: "m1", merchant_name: "Shop", merchant_slug: "shop",
  owner_email: "owner@example.com", plan_id: "growth", expected_amount_bdt: 1990,
  amount_bdt: 1900, payment_method: "bkash", sender_msisdn: "123",
  trx_id: "ABC123XYZ", status: "pending", verified: false,
  submitted_at: "2026-12-22T00:00:00Z", started_at: null, expires_at: null,
  verified_at: null, verified_by: null, rejected_at: null, rejection_reason: null,
  cancel_at_period_end: false, scheduled_plan_id: null, duplicate_trx_count: 2,
  merchant_pending_count: 2, merchant_rejected_count: 1, merchant_active_plan: "free",
};

describe("admin privacy and authorization helpers", () => {
  it("masks PII by default", () => {
    expect(maskEmail("owner@example.com")).not.toContain("owner@");
    expect(maskPhone("01712345678")).toBe("017••••678");
    expect(maskTrxId("ABC123XYZ")).toBe("ABC••••XYZ");
  });
  it("enforces role permissions", () => {
    expect(canPerform("owner", "admins.manage")).toBe(true);
    expect(canPerform("ops", "orders.decide")).toBe(true);
    expect(canPerform("support", "orders.decide")).toBe(false);
    expect(canPerform("viewer", "support.manage")).toBe(false);
  });
  it("only returns to admin paths", () => {
    expect(safeAdminReturnPath("/admin/orders?view=pending")).toBe("/admin/orders?view=pending");
    expect(safeAdminReturnPath("https://evil.example")).toBe("/admin");
    expect(safeAdminReturnPath("/merchant")).toBe("/admin");
  });
});

describe("admin risk and activation logic", () => {
  it("flags amount, duplicate TrxID, sender and duplicate pending risks", () => {
    const checks = orderRiskChecks(order);
    expect(checks.filter((check) => check.state === "fail")).toHaveLength(4);
  });
  it("explains merchant risk without a black-box score", () => {
    const flags = merchantRiskFlags(merchant, new Date("2026-12-22T00:00:00Z"));
    expect(flags).toContain("No service added");
    expect(flags).toContain("Low AI credits");
    expect(flags.some((flag) => flag.includes("Stuck activation"))).toBe(true);
  });
  it("derives activation from real milestones", () => {
    expect(activationStage(merchant).label).toBe("Signed up");
    expect(activationStage({ ...merchant, services_count: 1, hours_count: 7 }).label).toBe("Booking link ready");
    expect(activationStage({ ...merchant, bookings_count: 1 }).label).toBe("First booking");
  });
});
