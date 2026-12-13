const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await page.goto('http://localhost:3000/login');
  await page.fill('input[name="pw-email"]', 'skjoy22@gmail.com');
  await page.fill('input[name="pw-password"]', 'ajax-demo-2026');
  await Promise.all([
    page.waitForURL('**/merchant', { timeout: 30000 }),
    page.click('button:has-text("Log in with password")'),
  ]);

  // 1. Sidebar on contacts
  await page.goto('http://localhost:3000/merchant/contacts');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'proof-user-sidebar.png' });
  const sidebarColors = await page.evaluate(() => {
    const aside = document.querySelector('aside');
    if (!aside) return null;
    const items = Array.from(aside.querySelectorAll('a, button, span, p')).slice(0, 40).map(el => {
      const text = el.textContent?.trim();
      const style = window.getComputedStyle(el);
      return { text: text?.slice(0, 25), color: style.color, bg: style.backgroundColor };
    }).filter(x => x.text && x.text.length > 2);
    return items;
  });
  console.log('SIDEBAR SAMPLES:', JSON.stringify(sidebarColors.slice(0, 10), null, 2));

  // 2. Bookings
  await page.goto('http://localhost:3000/merchant/bookings');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'proof-user-bookings.png' });
  const bookingColors = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('span, p')).filter(el => el.textContent?.includes('Customer') || el.textContent?.includes('Due')).map(el => {
      const s = window.getComputedStyle(el);
      return { text: el.textContent?.trim(), color: s.color };
    });
  });
  console.log('BOOKING COLORS:', JSON.stringify(bookingColors, null, 2));

  // 3. Support
  await page.goto('http://localhost:3000/merchant/support');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'proof-user-support.png' });
  const supportColors = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('p, h2')).filter(el => el.textContent?.includes('reply') || el.textContent?.includes('Reach')).map(el => {
      const s = window.getComputedStyle(el);
      return { text: el.textContent?.trim(), color: s.color };
    });
  });
  console.log('SUPPORT COLORS:', JSON.stringify(supportColors, null, 2));

  // 4. Public booking step 1
  await page.goto('http://localhost:3000/b/shop-a');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'proof-user-booking-step1.png' });

  // 5. Public booking step 2
  const serviceLink = await page.locator('a[href*="service="]').first();
  if (await serviceLink.count()) {
    await serviceLink.click();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'proof-user-booking-step2.png' });
  }

  await browser.close();
  console.log('ALL SCREENSHOTS CAPTURED');
})();
