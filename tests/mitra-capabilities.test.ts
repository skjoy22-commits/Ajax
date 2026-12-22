import { describe, it, expect } from "vitest";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { calculateBurnForecast } from "@/lib/mitra/credits";
import { generateNudgeProposals } from "@/lib/mitra/nudges";
import { parseWhatsAppWebhook, verifyWhatsAppSignature } from "@/lib/whatsapp";
import { applyCouponDiscount } from "@/lib/coupons";
import { canAccessModule } from "@/lib/rbac";
import { resolveProviderAndModel } from "@/lib/ai/provider";
import { mergeBusyRanges } from "@/lib/google-calendar";

describe("Business Vertical Templates", () => {
  it("provides 20+ unique Bangladeshi service verticals with bilingual metadata", () => {
    expect(BUSINESS_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    const ids = new Set(BUSINESS_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(BUSINESS_TEMPLATES.length);
    for (const tpl of BUSINESS_TEMPLATES) {
      expect(tpl.name.en.length).toBeGreaterThan(0);
      expect(tpl.name.bn.length).toBeGreaterThan(0);
      expect(tpl.services.length).toBeGreaterThan(0);
    }
  });
});

describe("Mitra Credit Burn-Rate Forecast", () => {
  it("calculates days remaining and projected runout date", () => {
    const now = new Date("2026-11-25T00:00:00Z");
    const forecast = calculateBurnForecast(100, 70, now); // 10/day -> 10 days left
    expect(forecast.dailyAvg).toBe(10);
    expect(forecast.daysRemaining).toBe(10);
    expect(forecast.projectedRunoutDate).toBe("2026-12-05");
    expect(forecast.status).toBe("warning");
  });

  it("marks zero balance as critical", () => {
    const forecast = calculateBurnForecast(0, 35);
    expect(forecast.status).toBe("critical");
    expect(forecast.daysRemaining).toBe(0);
  });
});

describe("Mitra Decision Nudge Engine", () => {
  it("flags upcoming unpaid advance bookings and stale customer leads", () => {
    const now = new Date("2026-11-25T10:00:00Z");
    const proposals = generateNudgeProposals(
      [
        {
          id: "bk-1",
          start_at: "2026-11-26T10:00:00Z",
          status: "confirmed",
          advance_due: 2000,
          customer_name: "Nadia",
          customer_phone: "01711000000",
          service_name: "Bridal Makeup",
        },
      ],
      [
        {
          id: "conv-1",
          created_at: "2026-11-23T08:00:00Z",
          customer_name: "Rafi",
          last_sender: "customer",
          last_message_at: "2026-11-24T08:00:00Z",
        },
      ],
      now
    );

    expect(proposals).toHaveLength(2);
    expect(proposals[0].nudge_type).toBe("advance_due");
    expect(proposals[1].nudge_type).toBe("stale_lead");
  });
});

describe("WhatsApp Cloud API Webhook Parser", () => {
  it("extracts text messages and sender names from Meta webhook payload", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "12345" },
                contacts: [{ wa_id: "8801712345678", profile: { name: "Ayesha" } }],
                messages: [
                  {
                    id: "wamid.1",
                    from: "8801712345678",
                    type: "text",
                    text: { body: "Bridal makeup price koto?" },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const parsed = parseWhatsAppWebhook(payload);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({
      from: "8801712345678",
      name: "Ayesha",
      text: "Bridal makeup price koto?",
      messageId: "wamid.1",
      phoneNumberId: "12345",
    });
  });
});

describe("Booking Coupon Discount", () => {
  it("calculates percentage discount accurately", () => {
    const res = applyCouponDiscount(15000, 20);
    expect(res).toEqual({
      original: 15000,
      discountAmount: 3000,
      finalPrice: 12000,
    });
  });
});

describe("Multi-Staff RBAC Permissions", () => {
  it("restricts receptionist from billing/accounting while allowing bookings & inbox", () => {
    expect(canAccessModule("receptionist", "bookings")).toBe(true);
    expect(canAccessModule("receptionist", "inbox")).toBe(true);
    expect(canAccessModule("receptionist", "billing")).toBe(false);
    expect(canAccessModule("receptionist", "accounting")).toBe(false);
    expect(canAccessModule("accountant", "accounting")).toBe(true);
    expect(canAccessModule("owner", "settings")).toBe(true);
  });
});

describe("Multi-Provider AI Routing", () => {
  it("routes OpenRouter models when OPENROUTER_API_KEY is present", () => {
    const res = resolveProviderAndModel("auto", "openai/gpt-4o-mini", {
      geminiKey: "g-key",
      openrouterKey: "or-key",
    });
    expect(res).toEqual({ provider: "openrouter", model: "openai/gpt-4o-mini" });
  });

  it("defaults to the configured Gemini Flash model when GEMINI_API_KEY is present", () => {
    const res = resolveProviderAndModel("auto", undefined, {
      geminiKey: "g-key",
    });
    expect(res).toEqual({ provider: "gemini", model: "gemini-1.5-flash" });
  });
});

describe("Google Calendar Busy Slot Merge", () => {
  it("merges external calendar busy ranges with existing booking ranges", () => {
    const merged = mergeBusyRanges([[1000, 2000]], [{ startMs: 3000, endMs: 4000 }]);
    expect(merged).toEqual([
      [1000, 2000],
      [3000, 4000],
    ]);
  });
});

describe("WhatsApp Webhook HMAC Signature", () => {
  it("accepts valid sha256 signatures and rejects tampered payloads", async () => {
    const { createHmac } = await import("crypto");
    const secret = "test-app-secret";
    const body = '{"entry":[]}';
    const validSig = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

    expect(verifyWhatsAppSignature(body, validSig, secret)).toBe(true);
    expect(verifyWhatsAppSignature('{"entry":[1]}', validSig, secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, null, secret)).toBe(false);
  });
});
