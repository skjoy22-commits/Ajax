import { test, expect } from "@playwright/test";

// নোট: OTP-ইমেইল রেট-লিমিট (Supabase ২/ঘণ্টা) এড়াতে লগইন e2e পাসওয়ার্ড-
// ফলব্যাক দিয়ে চলে (ডেমো অ্যাকাউন্ট skjoy22@gmail.com, DB-সেট পাসওয়ার্ড)।
const DEMO_EMAIL = "skjoy22@gmail.com";
const DEMO_PASSWORD = "ajax-demo-2026";

test.describe("CUJ 1: মার্চেন্ট লগইন ও অনবোর্ডিং", () => {
  test("লগইন পেজ লোড হয় — ইমেইল-OTP + পাসওয়ার্ড ফলব্যাক দুটোই দৃশ্যমান", async ({ page }) => {
    await page.goto("/login");

    await expect(page.locator("h1")).toContainText("Log in");
    const emailInput = page.locator("input[name='email']");
    await expect(emailInput).toBeVisible();

    // পাসওয়ার্ড-ফলব্যাক ফর্মও থাকতে হবে (রেট-লিমিটের বিকল্প পথ)
    await expect(page.locator("input[name='pw-email']")).toBeVisible();
    await expect(page.locator("input[name='pw-password']")).toBeVisible();
  });

  test("পাসওয়ার্ড-লগইন → অনবোর্ডিং ফর্ম (নাম/সার্ভিস/দাম) দৃশ্যমান", async ({ page }) => {
    await page.goto("/login");
    await page.fill("input[name='pw-email']", DEMO_EMAIL);
    await page.fill("input[name='pw-password']", DEMO_PASSWORD);
    await Promise.all([
      page.waitForURL("**/merchant", { timeout: 30000 }),
      page.click("button:has-text('Log in with password')"),
    ]);

    await page.goto("/onboarding");
    // ফর্ম ফিল্ডগুলো যাচাই
    await expect(page.locator("input[name='name']")).toBeVisible();
    await expect(page.locator("input[name='service']")).toBeVisible();
    await expect(page.locator("input[name='price']")).toBeVisible();
    await expect(page.locator("input[name='duration']")).toBeVisible();
  });
});
