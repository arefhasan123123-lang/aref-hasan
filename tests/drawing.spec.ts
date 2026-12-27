// The one thread in which everything is drawn: is it really one, what does it cost, and what happens when it fails?
import { expect, test, type Page } from '@playwright/test';

const live = (page: Page) => page.locator('.living');
const mark = (page: Page) => page.locator('.stage');
const show = (page: Page, selector: string) => page.locator(selector).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

test.skip(({ browserName, channel }) => browserName !== 'chromium' || channel !== 'chrome', 'about how Chrome shares the graphics chip');

test('everything is drawn in one thread, and none of it on the page itself', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
      seen.push(args[0]);
      return getContext.apply(this, args);
    } as typeof getContext;
  });
  await page.goto('./');
  await expect(mark(page)).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  await expect(live(page)).toHaveAttribute('data-live', '');
  await show(page, '#work .depth');
  await expect(page.locator('#work .depth')).toHaveAttribute('data-live', 'true');
  expect(page.workers()).toHaveLength(1);
  await page.goto('./projects/smart-parking-escape/');
  await expect(page.locator('.project-visual .depth')).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  expect(page.workers()).toHaveLength(1);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
});

test('the pictures one looks at play, and no more than two at once keep the graphics chip', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const lost: string[] = [];
  page.on('console', (m) => /context|webgl/i.test(m.text()) && lost.push(m.text()));
  await page.goto('./');
  await expect(mark(page)).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  const boxes = ['#work .depth', ...[1, 2, 3, 4].map((n) => `.exhibit:nth-child(${n}) .depth`)];
  for (const box of [...boxes, ...[...boxes].reverse()]) {
    await show(page, box);
    await expect(page.locator(box)).toHaveAttribute('data-live', 'true');
    await expect(page.locator(`${box} canvas`)).toHaveAttribute('data-state', 'moving');
    expect(await page.locator('.depth canvas').count()).toBeLessThanOrEqual(2);
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(mark(page).locator('canvas')).toHaveAttribute('data-state', 'moving');
  await expect(live(page)).toHaveAttribute('data-state', 'running');
  expect(lost, 'the browser never had to take the chip away').toEqual([]);
});

test('a page opened in the background draws nothing until someone looks at it', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }));
  await page.goto('./projects/campusworld/');
  await page.waitForTimeout(2500);
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(page.workers()).toHaveLength(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(live(page)).toHaveAttribute('data-live', '', { timeout: 15_000 });
  await expect(live(page)).toHaveAttribute('data-state', 'running');
  await expect(page.locator('.project-visual .depth')).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
});

test('a thread that locks up leaves a page with still pictures, and everything comes back with it', async ({ page }) => {
  test.slow();
  await page.goto('./');
  await expect(mark(page)).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  void page.workers()[0]!.evaluate(() => {
    const end = Date.now() + 16_000;
    while (Date.now() < end);
  });
  await expect(live(page)).not.toHaveAttribute('data-live', '', { timeout: 14_000 });
  await expect(mark(page)).toHaveAttribute('data-live', 'false');
  await expect(page.locator('.stage picture')).toHaveCSS('opacity', '1');
  await page.locator('.hero-row').getByRole('link', { name: 'Explore my work' }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(live(page)).toHaveAttribute('data-live', '', { timeout: 20_000 });
  await expect(mark(page)).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  await expect(live(page).locator('canvas')).toHaveCount(1);
  await expect(mark(page).locator('canvas')).toHaveCount(1);
});

for (const [what, prepare] of [
  ['forbids workers', (page: Page) => page.addInitScript(() => {
    window.Worker = class { constructor() { throw new Error('not allowed'); } } as unknown as typeof Worker;
  })],
  ['cannot load the drawing thread', (page: Page) => page.route('**/worker-*.js', (route) => route.abort())],
] as const) {
  test(`a browser that ${what} draws on the page instead`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await prepare(page);
    await page.goto('./projects/campusworld/');
    await expect(live(page)).toHaveAttribute('data-live', '', { timeout: 15_000 });
    await expect(live(page)).toHaveAttribute('data-renderer', 'webgl');
    await expect(page.locator('.project-visual .depth')).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
    await page.goto('./');
    await expect(live(page)).toHaveAttribute('data-live', '', { timeout: 15_000 });
    await expect(page.locator('.stage img')).toBeVisible();
    await expect(page.locator('.stage canvas')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
