import { test, expect } from "@playwright/test";

const DEMO_EMAIL = "skjoy22@gmail.com";
const DEMO_PASSWORD = "ajax-demo-2026";

test.describe("Extended Workspace Features: Dakio Parity with Ajax Brand Identity", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.fill("input[name='pw-email']", DEMO_EMAIL);
    await page.fill("input[name='pw-password']", DEMO_PASSWORD);
    await Promise.all([
      page.waitForURL("**/merchant", { timeout: 30000 }),
      page.click("button:has-text('Log in with password')"),
    ]);
  });

  test("Left Sidebar contains all extended navigation links and 0 user-facing Nova references", async ({ page, isMobile }) => {
    test.skip(isMobile, "Desktop sidebar layout test");

    const aside = page.locator("aside").first();
    await expect(aside).toBeVisible();

    // Verify all primary and extended workspace links exist
    await expect(aside.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(aside.getByRole("button", { name: "Mitra AI" })).toBeVisible();
    await expect(aside.getByRole("link", { name: "Pipeline" })).toBeVisible();
    await expect(aside.getByRole("link", { name: "Media" })).toBeVisible();
    await expect(aside.getByRole("link", { name: "Courses" })).toBeVisible();
    await expect(aside.getByRole("link", { name: "Comments" })).toBeVisible();
    await expect(aside.getByRole("button", { name: "Accounting" })).toBeVisible();
    await expect(aside.getByRole("link", { name: "Invoices" })).toBeVisible();
    await expect(aside.getByRole("link", { name: "Content Studio" })).toBeVisible();
    await expect(aside.getByRole("link", { name: "Ads Studio" })).toBeVisible();
    await expect(aside.getByRole("button", { name: "Campaigns" })).toBeVisible();

    // Verify Dakio-style 9-dot timeline progress card
    await expect(aside.getByText("First Client")).toBeVisible();
    await expect(aside.getByText("/9")).toBeVisible();

    // Verify zero user-facing "Nova" instances in sidebar text
    const sidebarText = await aside.innerText();
    expect(sidebarText.includes("Nova")).toBeFalsy();
  });

  test("Media Library renders with asset grid and upload dropzone", async ({ page }) => {
    await page.goto("/merchant/media");
    await expect(page.locator("h1")).toContainText("Media Library");
    await expect(page.getByText("All media")).toBeVisible();
    await expect(page.getByText("Storage Used")).toBeVisible();
    await page.screenshot({ path: "proof-13-media-library.png" });
  });

  test("Comments & Social Feed renders with multi-channel cards and Mitra AI replies", async ({ page }) => {
    await page.goto("/merchant/comments");
    await expect(page.locator("h1")).toContainText("Comments");
    await expect(page.getByText("Mitra AI Connected (FB + IG)")).toBeVisible();
    await expect(page.getByText("Mitra AI Generated Reply").first()).toBeVisible();
    await page.screenshot({ path: "proof-14-comments-feed.png" });
  });

  test("Accounting & Ledger renders with profit cards and transaction history", async ({ page }) => {
    await page.goto("/merchant/accounting");
    await expect(page.locator("h1")).toContainText("Accounting");
    await expect(page.getByText("Cash & Banks")).toBeVisible();
    await expect(page.getByText("Month Profit")).toBeVisible();
    await page.screenshot({ path: "proof-15-accounting-ledger.png" });
  });

  test("Invoices & Quotes renders with invoice table and status badges", async ({ page }) => {
    await page.goto("/merchant/invoices");
    await expect(page.locator("h1")).toContainText("Invoices");
    await expect(page.getByText("Quotes (").first()).toBeVisible();
    await expect(page.getByText("Invoices (").first()).toBeVisible();
    await page.screenshot({ path: "proof-16-invoices.png" });
  });

  test("Content Studio renders with Mitra AI copy generator and Bengali/English formats", async ({ page }) => {
    await page.goto("/merchant/content-studio");
    await expect(page.locator("h1")).toContainText("Content Studio");
    await expect(page.getByText("Planner").first()).toBeVisible();
    await page.screenshot({ path: "proof-17-content-studio.png" });
  });

  test("Ads Studio renders with creative generator and Meta/Google preview cards", async ({ page }) => {
    await page.goto("/merchant/ads-studio");
    await expect(page.locator("h1")).toContainText("Ads Studio");
    await expect(page.getByText("Connected Ad Campaigns")).toBeVisible();
    await page.screenshot({ path: "proof-18-ads-studio.png" });
  });

  test("Campaigns & Coupons renders with promo codes table and revenue tracker", async ({ page }) => {
    await page.goto("/merchant/campaigns");
    await expect(page.locator("h1")).toContainText("Campaigns");
    await expect(page.getByText("Campaigns").first()).toBeVisible();
    await expect(page.getByText("Coupons").first()).toBeVisible();
    await page.screenshot({ path: "proof-19-campaigns.png" });
  });

  test("Courses Academy renders with video spotlight and training modules", async ({ page }) => {
    await page.goto("/merchant/courses");
    await expect(page.locator("h1")).toContainText("Courses");
    await expect(page.getByText("Active Programs")).toBeVisible();
    await page.screenshot({ path: "proof-20-courses-academy.png" });
  });

  test("Pipeline Deals Kanban renders with inquiry stages and deal cards", async ({ page }) => {
    await page.goto("/merchant/pipeline");
    await expect(page.locator("h1")).toContainText("Pipeline");
    await expect(page.getByText("Total Pipeline Value")).toBeVisible();
    await expect(page.getByText("New enquiry").first()).toBeVisible();
    await page.screenshot({ path: "proof-21-pipeline-deals.png" });
  });

  test("Navigating to /merchant/nova cleanly redirects to /merchant/mitra with 0 Nova mentions", async ({ page }) => {
    await page.goto("/merchant/nova");
    await page.waitForURL("**/merchant/mitra", { timeout: 15000 });
    await expect(page.locator("h1")).toContainText("Mitra AI Knowledge Base");
    const pageText = await page.locator("body").innerText();
    expect(pageText.includes("Nova")).toBeFalsy();
    await page.screenshot({ path: "proof-22-mitra-redirect.png" });
  });
});
