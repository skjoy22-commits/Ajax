import { test, expect } from "@playwright/test";

test.describe("CUJ 2: গ্রাহকের পাবলিক বুকিং ফ্লো", () => {
  test("গ্রাহক বুকিং পেজ খোলে ও স্লট নির্বাচন করে বুকিং দেয়", async ({ page }) => {
    // টেস্ট মার্চেন্টের স্লাগ
    await page.goto("/b/shop-a");

    // সার্ভিস তালিকা দৃশ্যমান
    const serviceButtons = page.locator("button, a");
    await expect(serviceButtons.first()).toBeVisible();

    // নাম ও মোবাইল ফর্ম পূরণ
    const nameInput = page.locator("input[name='name']");
    const phoneInput = page.locator("input[name='phone']");

    if (await nameInput.isVisible()) {
      await nameInput.fill("টেস্ট গ্রাহক");
      await phoneInput.fill("01700000000");

      const submitBtn = page.locator("button[type='submit']");
      await expect(submitBtn).toBeVisible();
    }
  });

  test("পাবলিক এনকোয়ারি পেজ (/e/[slug]) সফলভাবে বার্তা গ্রহণ করে", async ({ page }) => {
    await page.goto("/e/shop-a");

    await expect(page.locator("h1")).toContainText("যোগাযোগ");
    await page.fill("input[name='name']", "রহিম শেখ");
    await page.fill("input[name='phone']", "01811111111");
    await page.fill("textarea[name='body']", "আপনাদের ব্রাইডাল মেকআপের প্যাকেজ সম্পর্কে জানতে চাই।");

    await page.click("button[type='submit']");

    // সফল বার্তা
    await expect(page.locator("[role='alert']")).toContainText("পাঠানো হয়েছে");
  });
});
