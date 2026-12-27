import { expect, test } from '@playwright/test';
import { layoutProblems, PATHS, readThrough, SIZES } from './pages.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const [width, height] of SIZES) {
  test(`layout holds at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const path of PATHS) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      await readThrough(page);
      expect.soft(await layoutProblems(page), path).toEqual([]);
    }
  });

  test(`the mark never touches the name at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const path of ['./', './ar/']) {
      await page.goto(path);
      const gap = await page.evaluate(() => {
        const stage = document.querySelector('.stage')!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(document.querySelector('.hero h1')!);
        const name = range.getBoundingClientRect();
        const beside = stage.left + stage.width * 0.13 > name.right || stage.right - stage.width * 0.13 < name.left;
        return beside ? 1 : name.top + name.height * 0.06 - (stage.top + stage.height * 0.76);
      });
      expect.soft(gap, path).toBeGreaterThan(-2);
    }
  });
}

for (const width of [390, 1280]) {
  test(`text at 200% still fits at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['./', './ar/', './projects/mimo-ber-simulation/', './ar/projects/virus-propagation/']) {
      await page.goto(path);
      await page.addStyleTag({ content: 'html{font-size:200%}' });
      await readThrough(page);
      expect.soft(await layoutProblems(page), path).toEqual([]);
    }
  });
}
