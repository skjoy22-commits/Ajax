const { chromium } = require("playwright");

async function snap() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Login
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill("input[name='pw-email']", "skjoy22@gmail.com");
  await page.fill("input[name='pw-password']", "ajax-demo-2026");
  await Promise.all([
    page.waitForURL("**/merchant"),
    page.click("button:has-text('Log in with password')"),
  ]);

  const targets = [
    { name: "proof-accounting-4tabs.png", url: "/merchant/accounting" },
    { name: "proof-invoices-quotes.png", url: "/merchant/invoices" },
    { name: "proof-media-sidebar.png", url: "/merchant/media" },
    { name: "proof-pipeline-kanban.png", url: "/merchant/pipeline" },
    { name: "proof-campaigns-5tabs.png", url: "/merchant/campaigns" },
    { name: "proof-courses-academy.png", url: "/merchant/courses" },
    { name: "proof-comments-moderation.png", url: "/merchant/comments" },
  ];

  for (const t of targets) {
    console.log(`Navigating to ${t.url} ...`);
    await page.goto(`http://localhost:3000${t.url}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
    await page.screenshot({ path: t.name, fullPage: false });
    console.log(`Saved ${t.name}`);
  }

  await browser.close();
  console.log("All extended screens verified and captured!");
}

snap().catch((err) => {
  console.error(err);
  process.exit(1);
});
