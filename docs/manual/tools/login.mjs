import { chromium } from 'playwright-core';
const D = decodeURIComponent(new URL('.', import.meta.url).pathname).replace(/\/$/, '');
const ctx = await chromium.launchPersistentContext(D + '/profile', {
  channel: 'chrome', headless: false, viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2,
});
const page = ctx.pages()[0] ?? await ctx.newPage();
await page.goto('http://localhost:3000/login');
await page.waitForTimeout(1500);
if (page.url().includes('/login')) {
  await page.screenshot({ path: D + '/shots/0-2-login.png' });
  console.log('waiting for login...');
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20 * 60 * 1000 });
}
console.log('logged in:', page.url());
await page.waitForTimeout(1500);
await ctx.close();
