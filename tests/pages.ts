import type { Locator, Page } from '@playwright/test';
import sharp from 'sharp';
import { projects } from '../src/data.ts';

/** Every page, seen from the folder the site runs in. */
export const PATHS = ['./', './ar/'].flatMap((home) => [home, ...projects.map((p) => `${home}projects/${p.slug}/`)]);

export const SIZES: [number, number][] = [
  [320, 640], [360, 740], [375, 667], [390, 844], [412, 915], [430, 932], [768, 1024],
  [1024, 768], [1280, 720], [1440, 900], [1920, 1080],
  [667, 375], [844, 390], [932, 430], // phones held sideways
];

/** What the screen shows, as one brightness per pixel. */
export async function pixels(page: Page | Locator) {
  return sharp(await page.screenshot({ scale: 'css' })).removeAlpha().greyscale().raw().toBuffer();
}
/** The share of the screen that differs visibly between two pictures. */
export const differs = (a: Buffer, b: Buffer, by = 10) => a.reduce((n, v, i) => n + Number(Math.abs(v - b[i]!) > by), 0) / a.length;

/** Scrolls to the end, so everything that loads on approach has loaded. */
export async function readThrough(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.7) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 40));
    }
    scrollTo({ top: 0, behavior: 'instant' });
  });
}

/** Lists text that leaves the screen, is cut off by its box, or sits on top of other text. */
export function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > width) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${width}`);

    const boxes: { el: Element; r: DOMRect; text: string }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.nodeValue!.trim();
      const el = node.parentElement!;
      if (!text || el.closest('script,style,.sr,.skip,.header,dialog,svg,.spot')) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const strip = el.closest('.filter');
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue;
        if (!strip && (r.left < -1 || r.right > width + 1)) out.push(`off screen: "${text.slice(0, 40)}" ${Math.round(r.left)}..${Math.round(r.right)}`);
        // Compare ink, not line boxes: trim the spare space above and below the letters.
        const trim = r.height * 0.24;
        boxes.push({ el, text, r: new DOMRect(r.x, r.y + trim, r.width, r.height - trim * 2) });
      }
      const box = el.closest('button,a.btn,dd,dt,h1,h2,h3');
      if (box && !strip && box.scrollWidth > box.clientWidth + 1 && getComputedStyle(box).display !== 'inline') out.push(`cut off: "${text.slice(0, 40)}"`);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!, b = boxes[j]!;
        if (a.el === b.el) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 2 && y > 2) out.push(`overlap: "${a.text.slice(0, 30)}" and "${b.text.slice(0, 30)}"`);
      }
    }
    return [...new Set(out)];
  });
}

/**
 * Reads the whole page like a visitor and lists text that is hard to read against what is really
 * drawn behind it at that moment. Every text is measured with itself made invisible: the brightest
 * and darkest twentieth of the area under it must still be far enough from its own colour.
 */
export async function faintText(page: Page): Promise<string[]> {
  const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const light = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const { height, end } = await page.evaluate(() => ({ height: innerHeight, end: document.documentElement.scrollHeight - innerHeight }));
  const faint = new Map<string, number>();
  for (let y = 0; ; y = Math.min(end, y + height * 0.62)) {
    await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(900);
    const texts = await page.evaluate(() => {
      const out: { x: number; y: number; w: number; h: number; ink: string; size: number; weight: number; text: string }[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement!;
        const text = walker.currentNode.nodeValue!.trim();
        // Not text to read: the dot in the logo, labels inside drawings, and spots in the parking model that lie under a car.
        if (!text || el.closest('script,style,.sr,.skip,dialog,svg,.spot,.wordmark i') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        let seen = 1;
        for (let e: Element | null = el; e; e = e.parentElement) seen *= Number(getComputedStyle(e).opacity);
        if (seen < 0.95) continue; // still fading in
        const style = getComputedStyle(el);
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        for (const r of range.getClientRects()) {
          if (r.width < 3 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth || (r.top < 72 && !el.closest('.header'))) continue;
          out.push({ x: r.x, y: r.y + r.height * 0.18, w: r.width, h: r.height * 0.64, ink: style.color, size: parseFloat(style.fontSize), weight: Number(style.fontWeight), text: text.slice(0, 40) });
        }
      }
      return out;
    });
    const cover = await page.addStyleTag({ content: '* { color: transparent !important; -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; transition: none !important }' });
    const { data, info } = await sharp(await page.screenshot({ scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    await cover.evaluate((el) => (el as Element).remove());
    for (const t of texts) {
      const [r, g, b, a = 1] = t.ink.match(/[\d.]+/g)!.map(Number) as [number, number, number, number?];
      if (a < 0.5) continue;
      const under: number[] = [];
      for (let py = Math.floor(t.y); py < t.y + t.h; py++) {
        for (let px = Math.floor(t.x); px < t.x + t.w; px++) {
          const i = (py * info.width + px) * 3;
          under.push(light(data[i]!, data[i + 1]!, data[i + 2]!));
        }
      }
      under.sort((m, n) => m - n);
      const ink = light(r, g, b);
      const worst = Math.min(...[0.05, 0.95].map((k) => contrast(ink, under[Math.floor(under.length * k)]!)));
      const needed = t.size >= 24 || (t.size >= 18.6 && t.weight >= 700) ? 3 : 4.5;
      if (worst < needed) faint.set(t.text, Math.min(worst, faint.get(t.text) ?? 99));
    }
    if (y >= end) break;
  }
  return [...faint].map(([text, worst]) => `${worst.toFixed(1)}: "${text}"`);
}
