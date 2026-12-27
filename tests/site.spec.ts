import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { contact, projects, site } from '../src/data.ts';
import { KEYS } from '../src/lib/keys.ts';
import { PATHS, readThrough } from './pages.ts';

test('every page loads without console errors', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(`${page.url()} ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${page.url()} ${e.message}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  for (const path of PATHS) {
    await page.goto(path);
    await readThrough(page);
    await page.waitForTimeout(250);
  }
  expect(problems).toEqual([]);
});

test('every internal link and anchor leads somewhere', async ({ page, request }) => {
  const targets = new Set<string>();
  for (const path of PATHS) {
    await page.goto(path);
    for (const url of await page.$$eval('a[href]', (links) => links.map((a) => (a as HTMLAnchorElement).href))) targets.add(url);
  }
  const bodies = new Map<string, string>();
  for (const target of targets) {
    const url = new URL(target);
    if (url.origin !== new URL(page.url()).origin) continue;
    if (!bodies.has(url.pathname)) {
      const reply = await request.get(url.pathname);
      expect.soft(reply.status(), url.pathname).toBe(200);
      bodies.set(url.pathname, url.pathname.endsWith('.pdf') ? '' : await reply.text());
    }
    if (url.hash && url.hash !== '#') expect.soft(bodies.get(url.pathname), target).toContain(`id="${url.hash.slice(1)}"`);
  }
  const external = [...targets].filter((t) => !t.startsWith(new URL(page.url()).origin));
  expect(external.sort()).toEqual([contact.github, contact.linkedin, contact.email && `mailto:${contact.email}`].filter(Boolean).sort());
});

for (const lang of ['en', 'ar'] as const) {
  test(`CV downloads as a PDF (${lang})`, async ({ page }) => {
    await page.goto(lang === 'ar' ? './ar/' : './');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.hero a[download]').click()]);
    expect(site.cv[lang]).toContain(download.suggestedFilename());
    const file = await readFile((await download.path())!);
    expect(file.subarray(0, 5).toString()).toBe('%PDF-');
    expect(file.length).toBeGreaterThan(20_000);
  });

  test(`no accessibility violations (${lang})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const path of PATHS.filter((p) => p.startsWith('./ar/') === (lang === 'ar'))) {
      await page.goto(path);
      await readThrough(page);
      await page.waitForTimeout(200);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`), path).toEqual([]);
    }
  });
}

test('language switch keeps the page and is remembered', async ({ page }) => {
  await page.goto('./projects/mimo-ber-simulation/');
  await page.locator('.header .lang').click();
  await expect(page).toHaveURL(/\/ar\/projects\/mimo-ber-simulation\/$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('h1 bdi')).toHaveCSS('direction', 'ltr');
  await page.goto('./');
  await expect(page).toHaveURL(/\/ar\/$/);
  await page.locator('.header .lang').click();
  await expect(page).toHaveURL('./');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([KEYS.lang]);
});

test('what search engines, shared links and phones are pointed to is there', async ({ page, request, baseURL }) => {
  const addresses = PATHS.map((path) => new URL(path, site.url).href);
  const pictures = new Set([new URL('icon-512.png', site.url).href]);
  for (const [i, path] of PATHS.entries()) {
    await page.goto(path);
    const named = (selector: string) => page.$$eval(selector, (els) => els.map((el) => (el as HTMLLinkElement).href || (el as HTMLMetaElement).content));
    expect.soft(await named('link[rel="canonical"], meta[property="og:url"]')).toEqual([addresses[i], addresses[i]]);
    for (const address of await named('link[rel="alternate"]')) expect.soft(addresses).toContain(address);
    for (const picture of await named('link[rel*="icon"], meta[property="og:image"]')) pictures.add(picture);
  }
  for (const picture of pictures) {
    const reply = await request.get(picture.replace(site.url, baseURL!));
    expect.soft(reply.headers()['content-type'], picture).toMatch(/^image\//);
  }
  const map = await (await request.get('./sitemap.xml')).text();
  expect([...map.matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1])).toEqual(addresses);
  const app = await (await request.get('./site.webmanifest')).json() as { start_url: string; icons: { src: string }[] };
  const from = new URL('site.webmanifest', site.url);
  expect(new URL(app.start_url, from).href).toBe(site.url);
  expect(new URL(app.icons[0]!.src, from).href).toBe(new URL('icon-512.png', site.url).href);
});

test('navigation: hero button, project page, next project, back', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Explore my work' }).click();
  await expect(page.locator('#work')).toBeInViewport();
  await page.getByRole('link', { name: 'View project' }).click();
  await expect(page).toHaveURL(/campusworld\/$/);
  await expect(page.locator('h1')).toContainText('CampusWorld');
  await expect(page).toHaveTitle(/CampusWorld/);
  for (const p of [...projects.slice(1), projects[0]!]) {
    await page.locator('.next a').click();
    await expect(page.locator('h1')).toContainText(p.name);
    expect(await page.evaluate(() => scrollY)).toBeLessThan(5);
  }
  await page.goBack();
  await expect(page.locator('h1')).toContainText(projects.at(-1)!.name);
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page.locator('#projects')).toBeInViewport();
});

test('unknown address shows the not-found page', async ({ page, baseURL }) => {
  if (baseURL === site.url) expect((await page.goto('./no/such/page'))!.status()).toBe(404);
  else await page.goto('./404.html');
  await expect(page.locator('h1')).toContainText('does not exist');
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page.locator('.hero h1')).toBeVisible();
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('menu opens, holds focus, closes, and navigates', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Menu' }).tap();
    const menu = page.locator('dialog.menu');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await page.getByRole('button', { name: 'Menu' }).tap();
    await menu.getByRole('link', { name: 'Skills' }).tap();
    await expect(menu).toBeHidden();
    await expect(page.locator('#skills h2')).toBeInViewport();
  });

  test('touch targets are large enough', async ({ page }) => {
    for (const path of ['./', './ar/', './projects/smart-parking-escape/', './ar/projects/virus-propagation/']) {
      await page.goto(path);
      await readThrough(page);
      const small = await page.$$eval('a, button, input', (els) => els
        .filter((el) => el.checkVisibility() && !el.closest('.skip, .exhibit h3'))
        .map((el) => ({ r: el.getBoundingClientRect(), name: el.textContent || el.getAttribute('aria-label') }))
        .filter(({ r }) => r.width > 0 && (r.height < 28 || r.width < 28))
        .map(({ r, name }) => `${name} ${Math.round(r.width)}×${Math.round(r.height)}`));
      expect.soft(small, path).toEqual([]);
    }
  });
});

test('skills filter', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'MIMO & BER Simulation' }).click();
  await expect(page.locator('.groups li', { hasText: 'BER Simulation' })).toHaveAttribute('data-on', 'true');
  await expect(page.locator('.groups li', { hasText: 'Unreal Engine 5' })).toHaveAttribute('data-on', 'false');
});

test('mail address can be copied', async ({ page, context, browserName }) => {
  test.skip(!contact.email || browserName !== 'chromium', 'No mail address is shown, or the clipboard cannot be read here');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./');
  await page.getByRole('button', { name: 'Copy address' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(contact.email);
});

test('without a mail address the profile takes its place, and no address is left anywhere', async ({ page, request }) => {
  test.skip(Boolean(contact.email), 'A mail address is shown');
  await page.goto('./ar/');
  await expect(page.locator('.contact-lead a')).toHaveAttribute('href', contact.linkedin || contact.github);
  await expect(page.locator('.contact-lead button')).toHaveCount(0);
  const address = /mailto:|[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
  for (const path of [...PATHS, ...Object.values(site.cv).map((file) => `.${file}`)]) {
    expect.soft((await (await request.get(path)).body()).toString('latin1').match(address)?.[0], path).toBeUndefined();
  }
});

test('keyboard: skip link, visible focus, and the whole page can be tabbed', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari tabs through links only when that is switched on in its settings');
  await page.goto('./');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const seen: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const state = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { name: el.textContent!.trim(), tag: el.tagName, ring: getComputedStyle(el).outlineStyle };
    });
    if (state.tag === 'BODY') break;
    expect.soft(state.ring, state.name).toBe('solid');
    seen.push(state.name);
  }
  expect(seen).toEqual(expect.arrayContaining(['Explore my work', 'Download CV', 'View project', 'Back to top']));
  if (contact.email) expect(seen).toContain('Copy address');
});
