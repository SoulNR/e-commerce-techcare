import { chromium } from '../techcare-video/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const phase = process.argv[2] || 'before';
fs.mkdirSync('audit-screenshots', { recursive: true });

const browser = await chromium.launch({ headless: true });

for (const width of [390, 1280]) {
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4173/order/TC-261118-5521', { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(400);

  // If login modal appears, log in with demo buyer account
  const emailInput = page.locator('input[type="email"]');
  if (await emailInput.isVisible().catch(() => false)) {
    await emailInput.fill('buyer@techcare.id');
    await page.locator('input[type="password"]').fill('buyer123');
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(600);
  }

  await page.screenshot({ path: `audit-screenshots/B-${phase}-${width}.png`, fullPage: false });
  console.log(`Saved audit-screenshots/B-${phase}-${width}.png`);
  await context.close();
}

await browser.close();
