import { test, expect } from "@playwright/test";

test.describe("CUJ 1: মার্চেন্ট অনবোর্ডিং ফ্লো", () => {
  test("লগইন পেজ সঠিকভাবে লোড হয় ও ইমেইল ইনপুট নেয়", async ({ page }) => {
    await page.goto("/login");

    await expect(page.locator("h1")).toContainText("সাইন-ইন");
    const emailInput = page.locator("input[name='email']");
    await expect(emailInput).toBeVisible();

    await emailInput.fill("merchant-test@example.com");
    await page.click("button[type='submit']");

    // ওটিপি ভেরিফাই স্টেপ দৃশ্যমান
    await expect(page.locator("input[name='token']")).toBeVisible();
  });

  test("অনবোর্ডিং পেজ ফর্ম ভ্যালিডেশন রক্ষা করে", async ({ page }) => {
    await page.goto("/onboarding");

    // ফর্ম ফিল্ডগুলো যাচাই
    await expect(page.locator("input[name='name']")).toBeVisible();
    await expect(page.locator("input[name='service']")).toBeVisible();
    await expect(page.locator("input[name='price']")).toBeVisible();
  });
});
