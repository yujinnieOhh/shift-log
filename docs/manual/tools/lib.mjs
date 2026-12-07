import { chromium } from 'playwright-core';
export const D = decodeURIComponent(new URL('.', import.meta.url).pathname).replace(/\/$/, '');
export const BASE = 'http://localhost:3000';
export async function open({ headless = true, width = 1280, height = 860 } = {}) {
  const ctx = await chromium.launchPersistentContext(D + '/profile', {
    channel: 'chrome', headless, viewport: { width, height }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
  });
  const page = ctx.pages()[0] ?? await ctx.newPage();
  return { ctx, page };
}
export async function go(page, path) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
}
