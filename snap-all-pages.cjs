const { chromium } = require('@playwright/test');

const pages = [
  { name: '01-home', url: '/merchant' },
  { name: '02-mitra', url: '/merchant/mitra' },
  { name: '03-decisions', url: '/merchant/decisions' },
  { name: '04-contacts', url: '/merchant/contacts' },
  { name: '05-contacts-fields', url: '/merchant/contacts/fields' },
  { name: '06-contacts-enquiry', url: '/merchant/contacts/enquiry' },
  { name: '07-pipeline', url: '/merchant/pipeline' },
  { name: '08-services', url: '/merchant/services' },
  { name: '09-services-setup', url: '/merchant/services/setup' },
  { name: '10-bookings', url: '/merchant/bookings' },
  { name: '11-booking-settings', url: '/merchant/booking-settings' },
  { name: '12-inbox', url: '/merchant/inbox' },
  { name: '13-inbox-insights', url: '/merchant/inbox/insights' },
  { name: '14-media', url: '/merchant/media' },
  { name: '15-courses', url: '/merchant/courses' },
  { name: '16-comments', url: '/merchant/comments' },
  { name: '17-accounting', url: '/merchant/accounting' },
  { name: '18-invoices', url: '/merchant/invoices' },
  { name: '19-content-studio', url: '/merchant/content-studio' },
  { name: '20-ads-studio', url: '/merchant/ads-studio' },
  { name: '21-campaigns', url: '/merchant/campaigns' },
  { name: '22-billing', url: '/merchant/billing' },
  { name: '23-settings', url: '/merchant/settings' },
  { name: '24-support', url: '/merchant/support' },
  { name: '25-qr', url: '/merchant/qr' },
];

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  
  await page.goto('http://localhost:3000/login');
  await page.fill("input[name='pw-email']", 'skjoy22@gmail.com');
  await page.fill("input[name='pw-password']", 'ajax-demo-2026');
  await Promise.all([
    page.waitForURL('**/merchant'),
    page.click("button:has-text('Log in with password')")
  ]);

  for (const p of pages) {
    try {
      await page.goto(`http://localhost:3000${p.url}`, { waitUntil: 'networkidle', timeout: 10000 });
      await page.waitForTimeout(500);
      await page.screenshot({ path: `C:/Users/SHEIKH/Downloads/New folder (2)/ajax/audit-${p.name}.png` });
      console.log(`Captured ${p.name}`);
    } catch (e) {
      console.error(`Failed ${p.name}:`, e.message);
    }
  }

  await browser.close();
})();
