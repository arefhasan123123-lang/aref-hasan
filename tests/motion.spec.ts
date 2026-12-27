// The 3D mark in the hero, and what is left of the site when movement is not wanted or not possible.
import { chromium, expect, test, type Page } from '@playwright/test';
import { differs, pixels } from './pages.ts';

const mark = (page: Page) => page.locator('.stage canvas');
const awake = async (page: Page) => {
  await expect(page.locator('.stage')).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  await expect(mark(page)).toHaveAttribute('data-state', 'moving');
};
/** Only the mark, without the network behind it. */
const alone = '.living, .hero-text, .hero-row, .header { visibility: hidden !important }';

test('3D mark: moves by itself, turns towards the pointer and answers a click', async ({ page }) => {
  await page.goto('./');
  await awake(page);
  await page.addStyleTag({ content: alone });
  await page.waitForTimeout(1500);
  const start = await pixels(page);
  await page.waitForTimeout(1500);
  expect(differs(start, await pixels(page), 4)).toBeGreaterThan(0.005);

  await page.mouse.move(60, 200, { steps: 6 });
  await page.waitForTimeout(1200);
  const left = await pixels(page);
  await page.mouse.move(1240, 600, { steps: 6 });
  await page.waitForTimeout(1200);
  expect(differs(left, await pixels(page))).toBeGreaterThan(0.05);

  const before = await pixels(page);
  await page.mouse.click(1240, 600);
  await page.waitForTimeout(160);
  expect(differs(before, await pixels(page))).toBeGreaterThan(0.02);
});

test('3D mark: stops while off screen', async ({ page }) => {
  await page.goto('./');
  await awake(page);
  await page.locator('#skills').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  await expect(mark(page)).toHaveAttribute('data-state', 'resting', { timeout: 3000 });
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await awake(page);
});

test('reduced motion: everything is there and nothing moves, until the visitor wants it to', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let largest = 0;
  page.on('response', async (r) => {
    if (r.url().endsWith('.js')) largest = Math.max(largest, (await r.body().catch(() => '')).length);
  });
  await page.goto('./');
  await expect(page.locator('.living')).toHaveAttribute('data-state', 'still', { timeout: 15_000 });
  await page.waitForTimeout(2000);
  await expect(page.locator('.stage canvas, .depth canvas')).toHaveCount(0);
  await expect(page.locator('.stage img')).toBeVisible();
  expect(largest, 'the 3D library is not downloaded').toBeLessThan(400_000);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  const now = await pixels(page);
  await page.waitForTimeout(900);
  expect(differs(now, await pixels(page), 2)).toBeLessThan(0.0003);

  await page.locator('.footer').getByRole('button', { name: 'Start motion' }).click();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page.locator('.living')).toHaveAttribute('data-state', 'running');
  await awake(page);
});

test('no WebGL: the still image stays and nothing breaks', async ({ baseURL }) => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-3d-apis', '--disable-gpu'] });
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(baseURL!);
  await page.waitForTimeout(3500);
  await expect(page.locator('.stage canvas')).toHaveCount(0);
  await expect(page.locator('.stage img')).toBeVisible();
  await page.goto(`${baseURL}projects/depth-parallax/`);
  await expect(page.locator('.project-visual img')).toBeVisible();
  expect(errors).toEqual([]);
  await browser.close();
});

test('without JavaScript the content is still there', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}ar/`);
  await expect(page.locator('.hero h1')).toBeVisible();
  await expect(page.locator('.exhibit')).toHaveCount(4);
  await context.close();
});
