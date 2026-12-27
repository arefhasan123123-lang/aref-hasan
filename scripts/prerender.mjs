// Turns the built app into real HTML pages: one per route and language, plus
// 404.html, sitemap.xml and robots.txt. Runs at the end of `npm run build`.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const DIST = 'dist';
const { render, routes, missing, href, site } = await import(pathToFileURL('dist-ssr/entry-server.js').href);
const origin = (process.env.SITE_ORIGIN ?? site.url).replace(/\/$/, '');
const base = (process.env.BASE_PATH ?? '/').replace(/\/$/, '');

let template = await readFile(join(DIST, 'index.html'), 'utf8');
const manifest = JSON.parse(await readFile(join(DIST, '.vite/manifest.json'), 'utf8'));

// Inline the stylesheet: it is small, and this saves a blocking request.
const cssTag = /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/;
const cssFile = cssTag.exec(template)?.[1];
if (!cssFile) throw new Error('No stylesheet found in the build output');
const css = await readFile(join(DIST, cssFile.slice(base.length)), 'utf8');
template = template.replace(cssTag, () => `<style>${css}</style>`);

const font = (name) => {
  const entry = Object.entries(manifest).find(([key]) => key.includes(name));
  if (!entry) throw new Error(`Font not found in the build: ${name}`);
  return `<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}/${entry[1].file}" />`;
};
const fonts = {
  en: [font('archivo-latin-wdth-normal')],
  ar: [font('archivo-latin-wdth-normal'), font('alexandria-arabic-wght'), font('ibm-plex-sans-arabic-arabic-400')],
};

// A visitor's choice about motion counts from the first moment, before the app has loaded.
const motion = `<script>try{var m=localStorage.getItem('motion');if(m==='on'||m==='off')document.documentElement.dataset.motion=m}catch(e){}</script>`;
// Returning visitors who chose Arabic land on the Arabic home page.
const remember = `<script>try{if(localStorage.getItem('lang')==='ar')location.replace('${base}/ar/'+location.hash)}catch(e){}</script>`;

function page(route) {
  const { head, html } = render(route, origin);
  const isRoot = route.lang === 'en' && route.page.kind === 'home';
  return template
    .replace('<html lang="en" dir="ltr">', `<html lang="${route.lang}" dir="${route.lang === 'ar' ? 'rtl' : 'ltr'}">`)
    .replace('<!--head-->', () => [isRoot ? remember : '', motion, ...fonts[route.lang], head].filter(Boolean).join('\n    '))
    .replace('<!--app-->', () => html)
    .replace(/(href|src)="\/(favicon|apple-touch-icon|site\.webmanifest)/g, `$1="${base}/$2`);
}

for (const route of routes) {
  const path = href(route.lang, route.page).slice(base.length);
  const file = join(DIST, path, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, page(route));
}
await writeFile(join(DIST, '404.html'), page(missing));

const today = new Date().toISOString().slice(0, 10);
const english = routes.filter((r) => r.lang === 'en');
const urls = routes.map((r) => {
  const alternates = ['en', 'ar'].map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${origin}${href(l, r.page)}"/>`).join('\n');
  return `  <url>\n    <loc>${origin}${href(r.lang, r.page)}</loc>\n    <lastmod>${today}</lastmod>\n${alternates}\n  </url>`;
});
await writeFile(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`);
await writeFile(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${origin}${base}/sitemap.xml\n`);
await rm(join(DIST, '.vite'), { recursive: true });
console.log(`prerendered ${routes.length} pages (${english.length} per language) for ${origin}${base}/`);
