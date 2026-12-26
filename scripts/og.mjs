// Social sharing images (1200×630), built from the illustrations and the real fonts.
// Usage: npm run og
import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { profile, projects } from '../src/data.ts';
import { DOT, MARK_PATH } from '../src/lib/monogram.ts';
import { openBrowser } from './browser.mjs';

const uri = async (path, type) => `data:${type};base64,${(await readFile(path)).toString('base64')}`;
const fonts = `
@font-face{font-family:A;font-weight:100 900;font-stretch:62% 125%;src:url(${await uri('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2', 'font/woff2')})}
@font-face{font-family:B;font-weight:100 900;src:url(${await uri('node_modules/@fontsource-variable/alexandria/files/alexandria-arabic-wght-normal.woff2', 'font/woff2')})}`;
const mark = `<svg viewBox="0 0 158 100"><path d="${MARK_PATH}" fill="#eef1f7" fill-rule="evenodd"/><circle cx="${DOT.x}" cy="${100 - DOT.y}" r="${DOT.r}" fill="#3578ff"/></svg>`;

const css = `${fonts}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#04060c;color:#eef1f7;font-family:A,B;position:relative;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.fade{position:absolute;inset:0;background:linear-gradient(to top,#04060c 4%,rgb(4 6 12/.75) 30%,transparent 66%)}
.top{position:absolute;top:48px;inset-inline:60px;display:flex;align-items:center;gap:20px;font-size:27px;font-weight:550;font-stretch:112%}
.top svg{height:32px}.top i{color:#3578ff;font-style:normal;font-weight:800}
.text{position:absolute;inset-inline:60px;bottom:50px}
h1{font-weight:560;font-stretch:122%;letter-spacing:-.045em;line-height:1;white-space:nowrap}
p{font-size:29px;line-height:1.4;color:#c3ccdb;margin-top:18px}
.dot{display:inline-block;width:.17em;height:.17em;border-radius:50%;background:#3578ff;margin-inline-start:.07em}
[lang=ar] h1{letter-spacing:0;line-height:1.3}
[lang=ar] .top{justify-content:flex-end}`;

const shell = (lang, body) => `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><style>${css}</style><body>${body}</body></html>`;
const top = `<div class="top" dir="ltr">${mark}<span>aref<i>.</i>hasan</span></div>`;

await mkdir('public/og', { recursive: true });
const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
async function shoot(name, markup) {
  await page.setContent(markup, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const file = await sharp(await page.screenshot()).jpeg({ quality: 84, mozjpeg: true }).toFile(`public/og/${name}.jpg`);
  console.log(name, `${(file.size / 1024).toFixed(0)}K`);
}

const metal = await uri('public/img/mark-1400.webp', 'image/webp');
for (const lang of ['en', 'ar']) {
  await shoot(`home-${lang}`, shell(lang, `
    <div class="bg" style="background:radial-gradient(60% 80% at ${lang === 'ar' ? 28 : 72}% 36%,#0d1a36,#060b17 55%,#04060c 80%)"></div>
    <img src="${metal}" style="position:absolute;width:680px;top:-134px;${lang === 'ar' ? 'left:-20px' : 'right:-20px'}">${top}
    <div class="text"><h1 style="font-size:${lang === 'ar' ? 128 : 146}px">${profile.name[lang]}<span class="dot"></span></h1><p>${profile.title[lang]}</p></div>`));
}
for (const p of projects) {
  const wide = p.image === 'campus' ? 'campus-1600' : `${p.image}-1280`;
  await shoot(p.slug, shell('en', `
    <img class="bg" src="${await uri(`public/img/${wide}.webp`, 'image/webp')}"><div class="fade"></div>${top}
    <div class="text"><h1 style="font-size:${p.name.length > 20 ? 66 : p.name.length > 14 ? 84 : 128}px">${p.name}</h1><p>${p.category.en}</p></div>`));
}
await browser.close();
