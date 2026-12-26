// Still image of the 3D mark (shown before WebGL starts, or instead of it) and the icons.
// Usage: npm run mark
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { DOT, MARK_PATH } from '../src/lib/monogram.ts';
import { openBrowser, serve } from './browser.mjs';

const server = await serve();
const browser = await openBrowser({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1400 } });
await page.goto(`${server.url}/site.webmanifest`).catch(() => {});
await page.goto(server.url);
const data = await page.evaluate(async () => {
  const { createHero } = await import('/src/hero/scene.ts');
  document.body.innerHTML = '<canvas style="display:block;width:1400px;height:1400px"></canvas>';
  const canvas = document.querySelector('canvas');
  await createHero(canvas, { still: true, width: 1400, height: 1400, ratio: 1 });
  return canvas.toDataURL('image/png');
});
const png = Buffer.from(data.split(',')[1], 'base64');
await sharp(png).toFile('art/out/mark.png');
for (const size of [1400, 800]) {
  const image = sharp(png).resize(size);
  const a = await image.clone().avif({ quality: 58, effort: 7 }).toFile(`public/img/mark-${size}.avif`);
  const w = await image.clone().webp({ quality: 82, effort: 6 }).toFile(`public/img/mark-${size}.webp`);
  console.log(`mark ${size}: avif ${(a.size / 1024).toFixed(0)}K, webp ${(w.size / 1024).toFixed(0)}K`);
}
await browser.close();
await server.close();

const icon = (pad, radius) => {
  const width = 158 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${50 - width / 2} ${width} ${width}">
  <rect x="${-pad}" y="${50 - width / 2}" width="${width}" height="${width}" rx="${radius}" fill="#070c18"/>
  <path d="${MARK_PATH}" fill="#eef1f7" fill-rule="evenodd"/>
  <circle cx="${DOT.x}" cy="${100 - DOT.y}" r="${DOT.r + 1.5}" fill="#3578ff"/>
</svg>
`;
};
await writeFile('public/favicon.svg', icon(24, 40));
await sharp(Buffer.from(icon(20, 38)), { density: 300 }).resize(32).png().toFile('public/favicon-32.png');
await sharp(Buffer.from(icon(40, 0)), { density: 300 }).resize(180).png().toFile('public/apple-touch-icon.png');
await sharp(Buffer.from(icon(48, 0)), { density: 600 }).resize(512).png().toFile('public/icon-512.png');
await writeFile('public/site.webmanifest', JSON.stringify({
  name: 'Aref Hasan', short_name: 'aref.hasan', start_url: '/', display: 'browser',
  background_color: '#04060c', theme_color: '#04060c',
  icons: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));
console.log('icons done');
