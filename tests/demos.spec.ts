import { expect, test } from '@playwright/test';

const open = async (page: import('@playwright/test').Page, slug: string) => {
  await page.goto(`./projects/${slug}/`);
  await page.locator('.demo').scrollIntoViewIfNeeded();
};

test('CampusWorld model: walking changes who you hear', async ({ page }) => {
  await open(page, 'campusworld');
  const readout = page.locator('.readout');
  const before = await readout.textContent();
  const plan = page.locator('.plan');
  await plan.scrollIntoViewIfNeeded();
  const box = (await plan.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height * 0.2);
  await expect(readout).not.toHaveText(before!);
  await plan.focus();
  const now = await plan.innerHTML();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => plan.innerHTML()).not.toBe(now);
});

test('Parking model: the plan frees the chosen car', async ({ page }) => {
  await open(page, 'smart-parking-escape');
  await page.getByRole('button', { name: /^Car 46/ }).click();
  await expect(page.locator('.readout')).toHaveText('Car 46 is blocked by 08 and 52.');
  await page.getByRole('button', { name: 'Run the plan' }).click();
  await expect(page.locator('.readout')).toHaveText('Car 46 is out.', { timeout: 12_000 });
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByRole('button', { name: /^Car 46/ })).toBeVisible();
});

test('MIMO model: results match theory for SISO, and ML wins', async ({ page }) => {
  await open(page, 'mimo-ber-simulation');
  const oneIn = async (row: string) => Number((await page.locator('.mimo tr', { hasText: row }).locator('td').textContent())!.replace(/^1 error in |[^\d]/g, ''));
  await expect.poll(() => oneIn('SISO'), { timeout: 20_000 }).toBeGreaterThan(0);
  const snr = 10 ** 1.2; // the 12 dB the model starts at
  const theory = 1 / (0.5 * (1 - Math.sqrt(snr / (1 + snr))));
  const siso = await oneIn('SISO');
  expect(Math.abs(siso - theory) / theory).toBeLessThan(0.12);
  expect(await oneIn('2×2 ML')).toBeGreaterThan(siso * 2);
});

test('Depth model: picture and depth map', async ({ page }) => {
  await open(page, 'depth-parallax');
  const map = page.getByRole('button', { name: 'Depth map' });
  await map.click();
  await expect(map).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.slider input').first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.slider output').first()).not.toHaveText('0%');
});

test('Virus model: steps, plays, and keeps the total constant', async ({ page }) => {
  await open(page, 'virus-propagation');
  const total = async () => (await page.locator('.states b').allTextContents()).reduce((a, b) => a + Number(b), 0);
  await expect.poll(total).toBe(16);
  await page.getByLabel('Detection chance').fill('0'); // nothing gets caught, so the run cannot end early by luck
  await page.getByRole('button', { name: 'One step' }).click();
  await expect(page.locator('.net-time')).toHaveText('1');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(async () => Number(await page.locator('.net-time').textContent())).toBeGreaterThan(3);
  expect(await total()).toBe(16);
});

test('a model that did not arrive is asked for once more', async ({ page }) => {
  let requests = 0;
  await page.route('**/assets/Campus-*.js', (route) => (requests++ ? route.continue() : route.abort()));
  await open(page, 'campusworld');
  await expect(page.locator('.plan')).toBeVisible({ timeout: 15_000 });
});

test('a page from before an update is opened anew when its files are gone', async ({ page }) => {
  let answers = 0; // the page, then the question whether there is a new version, then the page once more
  await page.route('**/projects/campusworld/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({ response, body: ++answers === 2 ? html.replaceAll('/assets/index-', '/assets/index-new-') : html });
  });
  await page.route('**/assets/Campus-*.js', (route) => (answers < 3 ? route.fulfill({ status: 404 }) : route.continue()));
  await open(page, 'campusworld');
  await expect(page.locator('.plan')).toBeVisible({ timeout: 15_000 });
  expect(answers).toBe(3);
});
