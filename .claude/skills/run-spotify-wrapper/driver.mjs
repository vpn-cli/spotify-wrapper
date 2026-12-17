// Drive the running app (mock mode) with Playwright: open a route, optionally click, screenshot, report console errors.
// usage: node .claude/skills/run-spotify-wrapper/driver.mjs [path=/] [--device iphone|pixel|desktop] [--click <selector>]... [--wait <text>] [--out <png>]
import { chromium, devices } from '@playwright/test';

const args = process.argv.slice(2);
const opt = { path: '/', device: 'iphone', clicks: [], wait: 'Karma Police', out: 'test-results/run/screenshot.png' };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--device') opt.device = args[++i];
  else if (a === '--click') opt.clicks.push(args[++i]);
  else if (a === '--wait') opt.wait = args[++i];
  else if (a === '--out') opt.out = args[++i];
  else opt.path = a;
}

// Same profiles as playwright.config.ts. Never localhost: Spotify OAuth/SDK only accept 127.0.0.1.
const BASE = process.env.APP_URL || 'http://127.0.0.1:3200';
const profiles = {
  iphone: devices['iPhone 15'],
  pixel: devices['Pixel 7'],
  desktop: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
};
if (!profiles[opt.device]) throw new Error(`unknown --device ${opt.device}`);

// iPhone/Pixel profiles default to webkit/chromium; force chromium so only one browser install is needed.
const { defaultBrowserType, ...profile } = profiles[opt.device];
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...profile, serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(BASE + opt.path, { waitUntil: 'domcontentloaded' });
if (opt.wait) await page.getByText(opt.wait).first().waitFor({ timeout: 60_000 });
for (const sel of opt.clicks) {
  await page.locator(sel).first().click();
  await page.waitForTimeout(800); // sheets/drawers animate in (GSAP/Motion)
}
await page.waitForTimeout(1000);
await page.screenshot({ path: opt.out });
const badge = await page.getByText(/mock spotify|LIVE spotify/).first().textContent().catch(() => null);
console.log(JSON.stringify({ url: page.url(), device: opt.device, mode: badge, screenshot: opt.out, consoleErrors: errors }, null, 2));
await browser.close();
process.exit(errors.length ? 1 : 0);
