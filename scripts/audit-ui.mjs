import { chromium } from '../techcare-video/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://127.0.0.1:4173';
const OUT_DIR = path.resolve('audit-screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const WIDTHS = [360, 390, 768, 1280, 1920];
const ROUTES = [
  { name: 'beranda', path: '/' },
  { name: 'katalog', path: '/shop' },
  { name: 'pesanan', path: '/orders' },
  { name: 'jasa-it', path: '/about' },
  { name: 'edukasi-qc', path: '/learn' },
  { name: 'checkout', path: '/checkout' },
  { name: 'qc', path: '/qc/TC-QC-X1C9-001' },
  { name: 'servis', path: '/servis' },
  { name: 'akun', path: '/akun' }
];

const browser = await chromium.launch({ headless: true });
const report = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await context.newPage();
  for (const route of ROUTES) {
    await page.goto(`${BASE_URL}${route.path}`, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasOverflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    const shotPath = path.join(OUT_DIR, `${route.name}-${width}.png`);
    await page.screenshot({ path: shotPath, fullPage: false });
    report.push({ width, route: route.name, ...overflow, shot: `audit-screenshots/${route.name}-${width}.png` });
  }
  await context.close();
}

await browser.close();

const failed = report.filter((r) => r.hasOverflow);
console.log(`Checked ${report.length} viewports/routes. Overflow detected: ${failed.length}`);
for (const r of report) {
  console.log(`  [${r.hasOverflow ? 'OVERFLOW' : 'OK'}] ${r.route} @ ${r.width}px (${r.scrollWidth}/${r.innerWidth}) -> ${r.shot}`);
}
if (failed.length > 0) process.exitCode = 1;
