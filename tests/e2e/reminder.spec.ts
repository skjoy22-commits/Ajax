import { test, expect } from "@playwright/test";

test.describe("CUJ 4 & চ্যাটবট ইন্টিগ্রেশন API চুক্তি", () => {
  test("ইনভ্যালিড ইন্টিগ্রেশন কী দিয়ে API এক্সেস প্রত্যাখ্যান করে (401)", async ({ request }) => {
    const res = await request.get("/api/integration/services", {
      headers: {
        Authorization: "Bearer invalid-secret-key-12345",
      },
    });

    expect(res.status()).toBe(401);
    const json = await res.json();
    expect(json.error).toBeTruthy();
  });

  test("কনসেন্ট ছাড়া গ্রাহকের চ্যাটে উত্তর পুশ 403 Forbidden দেয়", async ({ request }) => {
    const res = await request.post("/api/integration/reply", {
      headers: {
        Authorization: "Bearer 71f0e104caaef052effe63c0128b98f6810e370c45a37d90",
      },
      data: {
        conversation_id: "00000000-0000-0000-0000-000000000000",
        body: "টেস্ট উত্তর",
      },
    });

    // কনসেন্ট নেই বা কনভারসেশন পাওয়া যায়নি
    expect([403, 404]).toContain(res.status());
  });

  test("সঠিক ফরম্যাটে অডিট রসিদ গ্রহণ করে (/api/integration/receipt)", async ({ request }) => {
    const res = await request.post("/api/integration/receipt", {
      headers: {
        Authorization: "Bearer 71f0e104caaef052effe63c0128b98f6810e370c45a37d90",
      },
      data: {
        model: "gemini-1.5-flash",
        tokens_in: 150,
        tokens_out: 60,
        credits: 1,
        latency_ms: 380,
        action: "reply_generated",
      },
    });

    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.receipt_id).toBeTruthy();
  });
});
