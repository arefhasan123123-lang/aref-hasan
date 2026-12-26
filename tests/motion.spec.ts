import { chromium, expect, test } from '@playwright/test';

test('3D mark: appears, reacts to the pointer, and sleeps when idle', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.stage')).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  const canvas = page.locator('.stage canvas');
  await expect(canvas).toHaveAttribute('data-state', 'awake');
  await page.waitForTimeout(800);
  const before = await canvas.screenshot();
  await page.mouse.move(300, 300);
  await page.mouse.move(900, 500, { steps: 8 });
  await page.waitForTimeout(700);
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  await expect(canvas).toHaveAttribute('data-state', 'asleep', { timeout: 20_000 });
  const asleep = await canvas.screenshot();
  await page.waitForTimeout(800);
  expect((await canvas.screenshot()).equals(asleep)).toBe(true);
  await page.mouse.move(400, 400, { steps: 4 });
  await expect(canvas).toHaveAttribute('data-state', 'awake');
});

test('3D mark: stops while off screen', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('.stage canvas');
  await expect(canvas).toHaveAttribute('data-state', 'awake', { timeout: 15_000 });
  await page.locator('#skills').scrollIntoViewIfNeeded();
  await expect(canvas).toHaveAttribute('data-state', 'asleep', { timeout: 3000 });
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(canvas).toHaveAttribute('data-state', 'awake');
});

test('reduced motion: still image, no animation, no 3D download', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const scripts: string[] = [];
  page.on('request', (r) => scripts.push(r.url()));
  await page.goto('/');
  await page.waitForTimeout(3500);
  await expect(page.locator('.stage canvas')).toHaveCount(0);
  await expect(page.locator('.stage img')).toBeVisible();
  expect(scripts.filter((u) => /worker|scene|three/.test(u))).toEqual([]);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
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
  await page.goto(`${baseURL}/projects/depth-parallax/`);
  await expect(page.locator('.project-visual img')).toBeVisible();
  expect(errors).toEqual([]);
  await browser.close();
});

test('without JavaScript the content is still there', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}/ar/`);
  await expect(page.locator('.hero h1')).toBeVisible();
  await expect(page.locator('.exhibit')).toHaveCount(4);
  await context.close();
});
