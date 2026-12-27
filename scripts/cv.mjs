// Builds both CV PDFs from src/data.ts. Single column, real text and standard
// section names, so applicant tracking systems can read it.
// Usage: npm run cv
import { mkdir, readFile } from 'node:fs/promises';
import { contact, education, profile, projects, site, skills } from '../src/data.ts';
import { ui } from '../src/ui.ts';
import { openBrowser } from './browser.mjs';

const LABELS = {
  en: { summary: 'Summary', education: 'Education', projects: 'Projects', skills: 'Technical Skills', interests: 'Interests', concepts: 'academic concepts', tech: 'Technologies' },
  ar: { summary: 'نبذة', education: 'التعليم', projects: 'المشاريع', skills: 'المهارات التقنية', interests: 'الاهتمامات', concepts: 'مفاهيم أكاديمية', tech: 'التقنيات' },
};
// Extra facts worth a line on paper.
const NOTES = { campusworld: { en: ui.en.tested, ar: ui.ar.tested } };

const font = async (path) => `data:font/woff2;base64,${(await readFile(`node_modules/${path}`)).toString('base64')}`;
const faces = (
  await Promise.all(
    [
      ['CV', 400, '@fontsource/archivo/files/archivo-latin-400-normal.woff2'],
      ['CV', 600, '@fontsource/archivo/files/archivo-latin-600-normal.woff2'],
      ['CV Arabic', 400, '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2'],
      ['CV Arabic', 600, '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-600-normal.woff2'],
    ].map(async ([family, weight, file]) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(${await font(file)})}`),
  )
).join('');

const bare = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
// Lower-cases a phrase for use inside a sentence, but keeps acronyms and names.
const sentence = (s) => (/^(Rayleigh|Gaussian|Monte|State|Prototype)|^[A-Z][^a-z]/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const ltr = (s) => `<bdi dir="ltr">${s}</bdi>`;

function html(lang) {
  const l = LABELS[lang];
  const t = ui[lang];
  const list = (items) => items.join(lang === 'ar' ? '، ' : ', ');
  const skill = (s) => (lang === 'ar' ? (s.ar ?? ltr(s.name)) : s.name);

  const links = [
    contact.email && `<a href="mailto:${contact.email}">${contact.email}</a>`,
    contact.github && `<a href="${contact.github}">${bare(contact.github)}</a>`,
    contact.linkedin && `<a href="${contact.linkedin}">${bare(contact.linkedin)}</a>`,
    site.online && `<a href="${site.url}">${bare(site.url)}</a>`,
  ].filter(Boolean).map(ltr);

  const status = (p) =>
    p.status === 'academic' ? p.credit[lang] : p.status === 'completed' ? `${t.status.completed}${lang === 'ar' ? '، ' : ', '}${sentence(p.credit[lang])}` : t.status[p.status];
  const work = projects.map((p) => `
    <article>
      <h3>${ltr(p.name)} <span>${p.category[lang]}</span> <small>${status(p)}</small></h3>
      <ul>
        <li>${p.summary[lang]}</li>
        <li>${list(p.features[lang].map((f, i) => (i ? sentence(f) : f)))}.</li>
        ${NOTES[p.slug] ? `<li>${NOTES[p.slug][lang]}</li>` : ''}
      </ul>
      <p><b>${l.tech}:</b> ${list(p.tech.map(ltr))}</p>
    </article>`).join('');

  const groups = skills.map(({ group, items }) => {
    const used = items.filter((s) => s.level === 'practice').map(skill);
    const studied = items.filter((s) => s.level === 'concept').map(skill);
    const learning = items.filter((s) => s.level === 'learning').map(skill);
    const parts = [
      used.length && list(used),
      studied.length && `${l.concepts}: ${list(studied)}`,
      learning.length && `${t.levels.learning}: ${list(learning)}`,
    ].filter(Boolean);
    if (!used.length && !learning.length) return `<p><b>${group[lang]} (${l.concepts}):</b> ${list(studied)}</p>`;
    return `<p><b>${group[lang]}:</b> ${parts.join(lang === 'ar' ? '؛ ' : '; ')}</p>`;
  }).join('');

  return `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<title>${profile.name[lang]} - ${lang === 'ar' ? 'السيرة الذاتية' : 'CV'}</title>
<meta name="author" content="${profile.name[lang]}">
<meta name="description" content="${profile.title[lang]}">
<style>${faces}
@page{size:A4;margin:0}
*{margin:0;padding:0;box-sizing:border-box}
html{font-size:var(--size)}
body{width:210mm;padding:12mm 16mm 0;font:400 1rem/${lang === 'ar' ? 1.68 : 1.45} CV,'CV Arabic',sans-serif;color:#1b2230}
a{color:inherit;text-decoration:none}
h1{font-size:2.75rem;line-height:1.15;font-weight:600;letter-spacing:${lang === 'ar' ? 0 : '-.025em'};color:#070b14}
h1 i{display:inline-block;width:.17em;height:.17em;border-radius:50%;background:#1f63ea;margin-inline-start:.08em}
.title{font-size:1.22rem;color:#1f4fb8;margin-top:.1rem}
.links{display:flex;flex-wrap:wrap;gap:0 1.5rem;margin-top:.35rem;color:#3b4557}
h2{font-size:1.16rem;font-weight:600;color:#070b14;border-bottom:.7pt solid #aab4c6;padding-bottom:.15rem;margin:1rem 0 .5rem}
h3{font-size:1.07rem;font-weight:600;color:#070b14;display:flex;gap:.6em;align-items:baseline}
h3 span{font-weight:400;color:#4a5569}
h3 small{font-size:1rem;font-weight:400;color:#4a5569;margin-inline-start:auto}
article{margin-bottom:.62rem}
ul{padding-inline-start:1.1rem}
li::marker{color:#1f63ea}
b{font-weight:600;color:#070b14}
.skills p{margin-bottom:.16rem}
</style></head><body>
<header><h1>${profile.name[lang]}<i></i></h1><p class="title">${profile.title[lang]}</p><p class="links">${links.join(' ')}</p></header>
<section><h2>${l.summary}</h2><p>${profile.about[lang].join(' ')}</p></section>
<section><h2>${l.education}</h2><p><b>${education.field[lang]}</b>${education.university[lang] ? `, ${education.university[lang]}` : ''} (${education.status[lang]})</p></section>
<section><h2>${l.projects}</h2>${work}</section>
<section class="skills"><h2>${l.skills}</h2>${groups}</section>
<section><h2>${l.interests}</h2><p>${list(profile.interests.map((i) => i[lang]))}</p></section>
</body></html>`;
}

await mkdir('public/cv', { recursive: true });
const browser = await openBrowser();
for (const lang of ['en', 'ar']) {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 } });
  await page.setContent(html(lang), { waitUntil: 'load' });
  // Largest text size that still fits one A4 page.
  const size = await page.evaluate(async () => {
    await document.fonts.ready;
    const limit = (286 / 25.4) * 96;
    let pt = 10.4;
    do {
      pt -= 0.1;
      document.documentElement.style.setProperty('--size', `${pt}pt`);
    } while (document.body.offsetHeight > limit && pt > 7.5);
    return pt.toFixed(1);
  });
  await page.pdf({ path: `public${site.cv[lang]}`, preferCSSPageSize: true, printBackground: true, tagged: true, outline: false });
  console.log(`public${site.cv[lang]} (${size}pt)`);
}
await browser.close();
