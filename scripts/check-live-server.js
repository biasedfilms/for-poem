import { chromium, expect } from '@playwright/test';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:5500/').origin;
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const failures = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', response => {
    if (response.status() >= 400) failures.push({ status: response.status(), path: new URL(response.url()).pathname });
  });
  page.on('request', request => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) external.push(url.origin);
  });

  await page.goto(origin);
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await expect(page.getByRole('heading', { name: 'Welcome to For Poem' })).toBeVisible();
  await page.getByRole('button', { name: 'Open desktop' }).click();
  const gift = page.locator('.app-window[data-app="music-box"]');
  await expect(gift.getByRole('heading', { name: 'A small delivery' })).toBeVisible();
  await gift.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('.app-grid [data-launch="calculator"]').click();
  const calculator = page.locator('.app-window[data-app="calculator"]');
  await calculator.getByLabel('Expression').fill('2 * (3 + 4)');
  await calculator.getByLabel('Expression').press('Enter');
  await expect(calculator.getByLabel('Expression')).toHaveValue('14');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Applications' })).toBeVisible();
  await expect(page.locator('.app-window[data-app="calculator"]')).toBeVisible();
  await page.locator('.app-grid [data-launch="piano"]').click();
  const piano = page.locator('.app-window[data-app="piano"]');
  await expect(piano.getByRole('heading', { name: 'Piano', exact: true }).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(piano.getByRole('button', { name: 'Home', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await piano.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Applications' })).toBeVisible();
  expect(errors).toEqual([]);
  expect(failures).toEqual([]);
  expect(external).toEqual([]);
  console.log('PASS: welcome, Music Box, Calculator, persisted reload, Piano, mobile home; no browser errors, failed HTTP responses or third-party requests.');
  await context.close();
} finally {
  await browser.close();
}
