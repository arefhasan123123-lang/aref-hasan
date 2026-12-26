import type { Page } from '@playwright/test';
import { projects } from '../src/data.ts';

export const PATHS = ['', '/ar'].flatMap((base) => [`${base}/`, ...projects.map((p) => `${base}/projects/${p.slug}/`)]);

export const SIZES: [number, number][] = [
  [320, 640], [360, 740], [375, 667], [390, 844], [412, 915], [430, 932], [768, 1024],
  [1024, 768], [1280, 720], [1440, 900], [1920, 1080],
  [667, 375], [844, 390], [932, 430], // phones held sideways
];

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
