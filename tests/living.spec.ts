// The living background and the moving pictures, in real browsers, with a real pointer and real fingers.
import { chromium, expect, test, type Page } from '@playwright/test';
import { projects } from '../src/data.ts';
import { KEYS } from '../src/lib/keys.ts';
import { MAX_ZONES } from '../src/living/gl.ts';
import { SCENES, TEXT, type SceneName } from '../src/living/scenes.ts';
import { differs, faintText, PATHS, pixels, SIZES } from './pages.ts';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const SCREENS = { phone: PHONE, desktop: DESKTOP };

const living = (page: Page) => page.locator('.living');
const read = (page: Page) => living(page).evaluate((el) => {
  const { state, mode, figure, renderer, links, stray, level } = el.dataset;
  return { state, mode, figure, renderer, links: Number(links), stray: Number(stray), level: Number(level) };
});
const alive = async (page: Page) => {
  await expect(living(page)).toHaveAttribute('data-live', '', { timeout: 15_000 });
  await expect(living(page)).toHaveAttribute('data-state', 'running');
};
/** Waits until the nodes have found their places, and says how far they still sway around them. */
const settled = async (page: Page) => {
  await expect.poll(async () => (await read(page)).stray, { timeout: 15_000 }).toBeLessThan(20);
  return (await read(page)).stray;
};
/** Everything except the network, so that only its own movement counts. */
const alone = '.stage, .hero-text, .header, .hero-row { visibility: hidden !important }';

/** The share of the screen that changes on its own within some milliseconds. */
const changes = async (page: Page, wait: number) => {
  const now = await pixels(page);
  await page.waitForTimeout(wait);
  return differs(now, await pixels(page));
};

for (const [name, screen] of Object.entries(SCREENS)) {
  test.describe(name, () => {
    test.use(screen);

    for (const path of ['./', './ar/']) {
      test(`the network is there at first sight, and lives on its own (${path})`, async ({ page }) => {
        await page.goto(path);
        await alive(page);
        await page.waitForTimeout(3000);
        const { mode, links } = await read(page);
        expect(mode).toBe('idle');
        expect(links).toBeGreaterThan(80);
        await page.addStyleTag({ content: alone });
        expect(await changes(page, 1500)).toBeGreaterThan(0.01);
        const later = await pixels(page);
        await page.addStyleTag({ content: '.living { visibility: hidden }' });
        expect(differs(later, await pixels(page))).toBeGreaterThan(0.03);
      });
    }

    test('it turns into other figures from section to section', async ({ page }) => {
      await page.goto('./');
      await alive(page);
      for (const [id, scene] of [['skills', 'skills'], ['education', 'education'], ['contact', 'contact']] as [string, SceneName][]) {
        await page.locator(`#${id}`).evaluate((el) => scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * 0.1, behavior: 'instant' }));
        await expect.poll(async () => (await read(page)).figure, { timeout: 8000 }).toMatch(new RegExp(SCENES[scene].figures.join('|')));
      }
    });

    test('motion can be switched off, stays off, and comes back', async ({ page }) => {
      const flip = async (label: string) => {
        if (name === 'phone') await page.getByRole('button', { name: 'Menu' }).tap();
        await page.locator(name === 'phone' ? 'dialog.menu' : '.header').getByRole('button', { name: label }).click();
        if (name === 'phone') await page.keyboard.press('Escape');
      };
      const stillness = async () => {
        await expect(living(page)).toHaveAttribute('data-state', 'still');
        await expect(page.locator('.stage canvas, .depth canvas')).toHaveCount(0);
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
        expect(await changes(page, 900)).toBeLessThan(0.0003);
      };
      await page.goto('./');
      await alive(page);
      await flip('Stop motion');
      await stillness();
      await page.goto('./projects/campusworld/');
      await stillness();
      await page.goto('./');
      await flip('Start motion');
      await alive(page);
      await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
    });

    for (const { slug } of projects) {
      test(`the picture of ${slug} plays its own animation`, async ({ page }) => {
        await page.goto(`./projects/${slug}/`);
        const picture = page.locator('.project-visual .depth');
        await picture.scrollIntoViewIfNeeded();
        await expect(picture).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
        await page.waitForTimeout(2500);
        const now = await pixels(picture);
        await page.waitForTimeout(1500);
        const later = await pixels(picture);
        expect(differs(now, later)).toBeGreaterThan(0.01);
        // Its upper edge dissolves, so the network behind it shows through there.
        await page.addStyleTag({ content: '.living { visibility: hidden }' });
        const edge = (await pixels(picture)).subarray(0, screen.viewport.width);
        expect(Math.max(...edge)).toBeLessThan(12);
      });
    }
  });
}

for (const [name, screen, paths] of [
  ['phone', PHONE, PATHS],
  ['desktop', DESKTOP, PATHS],
  ['small phone', { ...PHONE, viewport: { width: 320, height: 640 } }, ['./', './ar/']],
  ['tablet', { ...PHONE, viewport: { width: 768, height: 1024 } }, ['./', './ar/']],
] as const) {
  test.describe(`texts stay readable over everything that moves (${name})`, () => {
    test.use(screen);
    test.skip(({ channel }) => channel === 'msedge', 'draws exactly like Chrome');
    for (const path of paths) {
      test(path, async ({ page }) => {
        test.slow();
        await page.goto(path);
        await alive(page);
        expect(await faintText(page)).toEqual([]);
      });
    }
  });
}

test('the network keeps clear of every text, however many share the screen', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of PATHS) {
    await page.goto(path);
    for (const [width, height] of [...SIZES, [1024, 1366], [2560, 1440]] as const) {
      await page.setViewportSize({ width, height });
      const most = await page.evaluate((selector) => {
        const texts = [...document.querySelectorAll(`${selector}, .header .brand, .header .nav, .header .lang`)];
        let most = 0;
        for (let y = 0; y < document.documentElement.scrollHeight; y += 120) {
          scrollTo({ top: y, behavior: 'instant' });
          const near = texts.map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.top < innerHeight + 80 && r.bottom > -80);
          most = Math.max(most, near.length);
        }
        return most;
      }, TEXT);
      expect.soft(most, `${path} at ${width}×${height}`).toBeLessThanOrEqual(MAX_ZONES);
    }
  }
});

test('the pointer moves the network, and it recovers', async ({ page }) => {
  await page.setViewportSize(DESKTOP.viewport);
  await page.goto('./');
  await alive(page);
  const calm = await settled(page);
  for (let i = 0; i < 24; i++) {
    await page.mouse.move(980 + Math.sin(i / 3) * 170, 330 + Math.cos(i / 3) * 150, { steps: 4 });
    await page.waitForTimeout(90);
  }
  await expect.poll(async () => (await read(page)).mode).toBe('interactive');
  await expect.poll(async () => (await read(page)).stray).toBeGreaterThan(calm * 1.2);
  await page.mouse.down();
  await expect.poll(async () => (await read(page)).stray, { timeout: 8000 }).toBeGreaterThan(calm * 2);
  await page.mouse.up();
  await expect.poll(async () => (await read(page)).mode, { timeout: 12_000 }).toBe('idle');
  await expect.poll(async () => (await read(page)).stray, { timeout: 15_000 }).toBeLessThan(calm * 1.6);
});

test.describe('fingers', () => {
  test.use(PHONE);
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chrome lets a test hold a finger on the screen');

  const finger = async (page: Page) => {
    const session = await page.context().newCDPSession(page);
    return (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  };

  test('tap, hold and sideways drag move the network, and it recovers', async ({ page }) => {
    await page.goto('./ar/');
    await alive(page);
    const calm = await settled(page);
    const touch = await finger(page);
    await touch('touchStart', 300, 330);
    await page.waitForTimeout(700);
    for (let i = 0; i < 40; i++) {
      await touch('touchMove', 300 - i * 5, 330 + Math.sin(i / 5) * 24);
      await page.waitForTimeout(30);
    }
    await expect.poll(async () => (await read(page)).stray).toBeGreaterThan(calm * 1.8);
    expect((await read(page)).mode).toBe('interactive');
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await touch('touchEnd');
    await expect.poll(async () => (await read(page)).mode, { timeout: 12_000 }).toBe('idle');
  });

  test('turning the phone turns the scene', async ({ page }) => {
    await page.goto('./');
    await alive(page);
    await expect(page.locator('.stage')).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
    const session = await page.context().newCDPSession(page);
    const hold = async (gamma: number) => {
      await session.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 0, beta: 45, gamma });
      await page.waitForTimeout(900);
      return pixels(page.locator('.stage'));
    };
    await hold(0);
    const left = await hold(-20);
    const right = await hold(20);
    expect(differs(left, right, 24)).toBeGreaterThan(0.12);
  });

  test('the page scrolls under the finger as on any other site', async ({ page }) => {
    await page.goto('./');
    await alive(page);
    const touch = await finger(page);
    for (const [x, y] of [[200, 600], [200, 260], [60, 330], [330, 780]] as const) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(250);
      await touch('touchStart', x, y);
      for (let i = 1; i <= 20; i++) {
        await touch('touchMove', x, y - i * 10);
        await page.waitForTimeout(16);
      }
      expect(await page.evaluate(() => scrollY), `from ${x}, ${y}`).toBeGreaterThan(160);
      await touch('touchEnd');
    }
  });
});

test('the choice about motion counts before the app has loaded', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'off'), KEYS.motion);
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('what another site at the same address has stored does not count here', async ({ page }) => {
  await page.addInitScript(() => Object.assign(localStorage, { motion: 'off', lang: 'ar', language: 'ar' }));
  await page.goto('./');
  await alive(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('a hidden page stops drawing and carries on later', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  const hide = (hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await expect(living(page)).toHaveAttribute('data-state', 'paused');
  await page.addStyleTag({ content: alone });
  await page.waitForTimeout(100);
  expect(await changes(page, 700)).toBeLessThan(0.0003);
  await hide(false);
  await alive(page);
});

test.describe('older and weaker browsers', () => {
  test.skip(({ browserName, channel }) => browserName !== 'chromium' || channel !== 'chrome');

  for (const [what, args, prepare, renderer] of [
    ['without a graphics chip', ['--disable-3d-apis', '--disable-gpu'], () => {}, 'canvas'],
    ['without drawing in workers', [], () => Reflect.deleteProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen'), 'webgl'],
  ] as const) {
    test(`${what} the network still lives`, async ({ baseURL }) => {
      const browser = await chromium.launch({ channel: 'chrome', args: [...args, ...(args.length ? [] : ['--enable-gpu', '--use-angle=d3d11'])] });
      const page = await (await browser.newContext(PHONE)).newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(prepare);
      await page.goto(baseURL!);
      await alive(page);
      await page.waitForTimeout(3500);
      const status = await read(page);
      expect(status.renderer).toBe(renderer);
      expect(status.links).toBeGreaterThan(40);
      expect(errors).toEqual([]);
      await browser.close();
    });
  }

  test('when the browser takes the graphics chip away, the network starts again', async ({ baseURL }) => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] });
    const page = await browser.newPage();
    await page.addInitScript(() => Reflect.deleteProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen'));
    await page.goto(baseURL!);
    await alive(page);
    await page.waitForTimeout(4500);
    await page.evaluate(() => {
      const canvas = document.querySelector('.living canvas') as HTMLCanvasElement;
      canvas.id = 'lost';
      canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
    });
    await expect(page.locator('#lost')).toHaveCount(0);
    await expect(page.locator('.living canvas')).toHaveCount(1);
    await alive(page);
    expect((await read(page)).renderer).toBe('webgl');
    await browser.close();
  });
});
