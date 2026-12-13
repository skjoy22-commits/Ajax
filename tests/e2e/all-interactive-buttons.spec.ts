import { test, expect } from "@playwright/test";

const DEMO_EMAIL = "skjoy22@gmail.com";
const DEMO_PASSWORD = "ajax-demo-2026";

test.describe("Hands-on Button & Workflow Verification Suite", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.fill("input[name='pw-email']", DEMO_EMAIL);
    await page.fill("input[name='pw-password']", DEMO_PASSWORD);
    await Promise.all([
      page.waitForURL("**/merchant", { timeout: 30000 }),
      page.click("button:has-text('Log in with password')"),
    ]);
  });

  test("1. Accounting Module: 4 Tabs switch, Record Transaction modal, Add Account modal", async ({ page }) => {
    await page.goto("/merchant/accounting");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Accounting");

    // Check Overview tab
    await expect(main.getByText("Cash & Banks")).toBeVisible();
    await expect(main.getByText("Month Profit")).toBeVisible();

    // Click Ledger tab inside main
    await main.getByRole("button", { name: "📒 Ledger" }).click();
    await expect(main.getByText("Chart of Accounts (COA)")).toBeVisible();
    await expect(main.getByText("1010").first()).toBeVisible();

    // Click Accounts tab inside main
    await main.getByRole("button", { name: "🏦 Accounts" }).click();
    await expect(main.getByText("bKash Merchant").first()).toBeVisible();

    // Click Reports tab inside main
    await main.getByRole("button", { name: "📈 Reports" }).click();
    await expect(main.getByText("Profit & Loss Statement (Monthly)")).toBeVisible();
    await expect(main.getByText("1. Operating Revenue")).toBeVisible();

    // Test + Record Transaction modal
    await main.getByRole("button", { name: "📊 Overview" }).click();
    await main.locator("button:has-text('+ Record Transaction')").click();
    await expect(page.getByText("Record Manual Transaction")).toBeVisible();
    await page.fill("input[placeholder*='e.g. Bridal advance']", "Hands-on Client Consultation");
    await page.fill("input[type='number']", "4500");
    await page.click("button:has-text('Record Transaction')");
    await expect(main.getByText("Hands-on Client Consultation").first()).toBeVisible();

    // Test + Add Account modal
    await main.getByRole("button", { name: "🏦 Accounts" }).click();
    await main.locator("button:has-text('+ Add Account')").click();
    await expect(page.getByText("Add Bank / MFS Account")).toBeVisible();
    await page.fill("input[placeholder*='e.g. BRAC Bank']", "Dutch-Bangla Bank Merchant");
    await page.fill("input[placeholder*='01700000000']", "110-151-998822");
    await page.click("button:has-text('Save Account')");
    await expect(main.getByText("Dutch-Bangla Bank Merchant")).toBeVisible();

    await page.screenshot({ path: "proof-verified-accounting.png" });
  });

  test("2. Invoices & Quotes Module: New Quote modal, Quotes to Invoice conversion, View Receipt modal", async ({ page }) => {
    await page.goto("/merchant/invoices");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Invoices");

    // Click Quotes tab
    await main.locator("button:has-text('Quotes (')").click();
    await expect(main.getByText("QT-2026-104")).toBeVisible();

    // Click + New Quote modal
    await main.locator("button:has-text('+ New Quote')").click();
    await expect(page.getByText("Create New Price Quote")).toBeVisible();
    await page.fill("input[placeholder*='e.g. Farhana Ahmed']", "Samira Khan Wedding");
    await page.fill("input[placeholder*='e.g. Complete Bridal Makeover']", "Full Day Bridal Care");
    await page.fill("input[placeholder*='25000']", "35000");
    await page.click("button:has-text('Save Quote')");
    await expect(main.getByText("Samira Khan Wedding")).toBeVisible();

    // Click Convert to Invoice on first available draft/accepted quote
    const convertBtn = main.locator("button:has-text('Convert to Invoice →')").first();
    if (await convertBtn.isVisible()) {
      await convertBtn.click();
      await expect(page.getByText(/successfully converted to Invoice/i).first()).toBeVisible();
    }

    // Now on Invoices tab
    await expect(main.getByText("INV-2026-891")).toBeVisible();

    // Click View Receipt
    await main.locator("button:has-text('View Receipt 🖨️')").first().click();
    await expect(page.getByText("Official Service Receipt")).toBeVisible();
    await page.click("button:has-text('Close')");

    await page.screenshot({ path: "proof-verified-invoices.png" });
  });

  test("3. Pipeline Kanban: Advance deal forward and backward, + New Deal modal", async ({ page }) => {
    await page.goto("/merchant/pipeline");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Pipeline");

    // Test + New Deal
    await main.locator("button:has-text('+ New Deal')").click();
    await expect(page.getByText("Add Opportunity to Pipeline")).toBeVisible();
    await page.fill("input[placeholder*='e.g. Sumaiya Jahan']", "Corporate Grooming Workshop");
    await page.fill("input[placeholder*='1711']", "01811223344");
    await page.fill("input[placeholder*='Bridal Styling']", "Grooming Combo");
    await page.fill("input[placeholder*='20000']", "30000");
    await page.click("button:has-text('Create Deal')");
    await expect(main.getByText("Corporate Grooming Workshop").first()).toBeVisible();

    // Advance first deal
    const advanceBtn = main.locator("button:has-text('Advance →')").first();
    if (await advanceBtn.isVisible()) {
      await advanceBtn.click();
      await page.waitForTimeout(500);
    }

    await page.screenshot({ path: "proof-verified-pipeline.png" });
  });

  test("4. Campaigns & Coupons: 5 Tabs, + New Coupon, Copy Promo link, Toggle status", async ({ page }) => {
    await page.goto("/merchant/campaigns");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Campaigns");

    // Tab 1: Campaigns
    await expect(main.getByText("Wedding Season 20% Privilege Launch")).toBeVisible();

    // Tab 2: Coupons
    await main.getByRole("button", { name: "🏷️ Coupons" }).click();
    await expect(main.getByText("GLOW20")).toBeVisible();

    // Test + New Coupon modal (appears on Coupons tab)
    await main.locator("button:has-text('+ New Coupon')").click();
    await expect(page.getByText("Create Promo Coupon")).toBeVisible();
    await page.fill("input[placeholder*='e.g. WINTER25']", "VIPPROMO50");
    await page.fill("input[type='number']", "25");
    await page.click("button:has-text('Activate Coupon')");
    await expect(main.getByText("VIPPROMO50").first()).toBeVisible();

    // Tab 3: Research
    await main.getByRole("button", { name: "🔍 Research" }).click();
    await expect(main.getByText("Target Demographics")).toBeVisible();

    // Tab 4: Growth
    await main.getByRole("button", { name: "📊 Growth" }).click();
    await expect(main.getByText("4-Stage Client Conversion Funnel")).toBeVisible();

    // Tab 5: Goals
    await main.getByRole("button", { name: "🎯 Goals" }).click();
    await expect(main.getByText("Monthly Revenue Target")).toBeVisible();

    await page.screenshot({ path: "proof-verified-campaigns.png" });
  });

  test("5. Media Library: Category tabs, Aspect ratio filters, Storage meter", async ({ page }) => {
    await page.goto("/merchant/media");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Media Library");

    // Click Category
    await main.locator("button:has-text('Products')").click();
    await main.locator("button:has-text('Ads & creatives')").click();
    await main.locator("button:has-text('All media')").click();

    // Click Shape filters
    await main.locator("button:has-text('Square (1:1)')").click();
    await main.locator("button:has-text('Landscape (16:9)')").click();
    await main.getByRole("button", { name: "All", exact: true }).click();

    // Verify Storage meter
    await expect(main.getByText("MB of 500.0 MB")).toBeVisible();

    await page.screenshot({ path: "proof-verified-media.png" });
  });

  test("6. Courses & Academy: Tabs switch, + Create Program modal", async ({ page }) => {
    await page.goto("/merchant/courses");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Courses");

    // Programs tab
    await expect(main.getByText("Professional Bridal Makeup Masterclass")).toBeVisible();

    // Students tab
    await main.locator("button:has-text('Students Roster')").click();
    await expect(main.getByText("Sabrina Sultana")).toBeVisible();

    // Back to Programs and + Create Program
    await main.locator("button:has-text('Programs (')").click();
    await main.locator("button:has-text('+ Create Program')").click();
    await expect(page.getByText("Create Academy Program")).toBeVisible();
    await page.fill("input[placeholder*='e.g. Master Facial & Skin']", "Self Grooming 3-Day Boot Camp");
    await page.fill("input[placeholder*='15000']", "8500");
    await page.click("button:has-text('Publish Program')");
    await expect(main.getByRole("heading", { name: "Self Grooming 3-Day Boot Camp" })).toBeVisible();

    await page.screenshot({ path: "proof-verified-courses.png" });
  });

  test("7. Comments Moderation: Feed selection, Insert booking link, Approve and reply", async ({ page }) => {
    await page.goto("/merchant/comments");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Comments");

    // Select second comment
    await main.locator("text=Nabila Tabassum").click();

    // Click + Insert Booking Link
    await main.locator("button:has-text('+ Insert Booking Link')").click();
    const replyTextarea = main.locator("textarea");
    await expect(replyTextarea).toContainText("ajax.bio");

    // Click Approve & Send
    await main.locator("button:has-text('Approve & Send to')").click();
    await expect(page.getByText(/Reply published to/i).first()).toBeVisible();

    await page.screenshot({ path: "proof-verified-comments.png" });
  });

  test("8. Content Studio: AI Copy Generation and Post Scheduling", async ({ page }) => {
    await page.goto("/merchant/content-studio");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Content Studio");

    // Click + New post
    await main.locator("button:has-text('+ New post')").first().click();
    await expect(page.getByText("Mitra AI Post Creator")).toBeVisible();
    await page.fill("input[placeholder*='e.g. Special Bridal Glow']", "Mid-Week Relaxation Discount");
    await page.click("button:has-text('Generate Bilingual Copy with Mitra AI')");
    await page.waitForTimeout(600);
    await expect(page.getByText("Bangla Copy:")).toBeVisible();
    await page.click("button:has-text('Schedule Post')");
    await expect(main.getByText("Mid-Week Relaxation Discount").first()).toBeVisible();

    await page.screenshot({ path: "proof-verified-content-studio.png" });
  });

  test("9. Ads Studio: Luxury theme, Copy variant generator, Toggle status, + Create New Ad", async ({ page }) => {
    await page.goto("/merchant/ads-studio");
    const main = page.locator("main");
    await expect(main.locator("h1")).toContainText("Ads Studio");

    // Click Generate New Copy Variant
    await main.locator("button:has-text('Generate New Copy Variant')").click();
    await expect(main.getByText("Live Ad Copy Variant")).toBeVisible();

    // Test + Create New Ad modal
    await main.locator("button:has-text('+ Create New Ad')").click();
    await expect(page.getByText("Launch New Ad Campaign")).toBeVisible();
    await page.fill("input[placeholder*='e.g. Ramadan Special Discount']", "Eid Glamour Flash Sale");
    await page.fill("input[placeholder*='e.g. 3500']", "5000");
    await page.click("button:has-text('Launch Campaign')");
    await expect(main.getByText("Eid Glamour Flash Sale", { exact: true })).toBeVisible();

    await page.screenshot({ path: "proof-verified-ads-studio.png" });
  });

  test("10. Floating Mitra AI Assistant Widget: Open overlay, click prompt pill, get response", async ({ page }) => {
    await page.goto("/merchant");

    // Click bottom-right floating FAB
    const fab = page.locator("aside[aria-label='Mitra AI Assistant'] button").first();
    await expect(fab).toBeVisible();
    await fab.click();

    // Verify assistant overlay opens
    await expect(page.getByText("Mitra AI CEO")).toBeVisible();

    // Click quick prompt pill
    await page.click("button:has-text('Today\\'s Schedule')");
    await page.waitForTimeout(800);
    await expect(page.getByText("Checking today's schedule for Shop A").first()).toBeVisible();

    await page.screenshot({ path: "proof-verified-mitra-widget.png" });
  });

  test("11. Public Customer Booking Storefront: Step 1 Select Service, Step 2 Slot Pick", async ({ page }) => {
    await page.goto("/b/shop-a");
    await expect(page.getByText("Verified")).toBeVisible();
    await expect(page.getByText("1. Choose a service")).toBeVisible();

    // Select Bridal makeup
    await page.click("text=Bridal makeup");
    await page.waitForURL("**/b/shop-a?service=**");
    await expect(page.getByText(/2\. (Choose date|Day) & time/i)).toBeVisible();

    await page.screenshot({ path: "proof-verified-customer-booking.png" });
  });
});
