/** Title, description, canonical, hreflang, Open Graph and JSON-LD for a route. */
import { contact, education, profile, projects, type Lang } from '../data.ts';
import { ui } from '../ui.ts';
import { asset, href, type Route } from './router.tsx';

export function describe({ lang, page }: Route) {
  const t = ui[lang].meta;
  if (page.kind === 'project') {
    const p = projects.find((x) => x.slug === page.slug)!;
    return { title: t.projectTitle(p.name), description: p.summary[lang], image: `/og/${p.slug}.jpg` };
  }
  if (page.kind === 'missing') return { title: t.notFound, description: ui[lang].notFoundText, image: `/og/home-${lang}.jpg` };
  return { title: t.homeTitle, description: t.homeDescription, image: `/og/home-${lang}.jpg` };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function headTags(route: Route, origin: string): string {
  const { title, description, image } = describe(route);
  const { lang, page } = route;
  const url = (l: Lang) => origin + href(l, page);
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
  ];
  if (page.kind === 'missing') return [...tags, '<meta name="robots" content="noindex" />'].join('\n    ');

  tags.push(
    `<link rel="canonical" href="${url(lang)}" />`,
    `<link rel="alternate" hreflang="en" href="${url('en')}" />`,
    `<link rel="alternate" hreflang="ar" href="${url('ar')}" />`,
    `<link rel="alternate" hreflang="x-default" href="${url('en')}" />`,
    `<meta name="author" content="${esc(profile.name.en)}" />`,
    `<meta property="og:type" content="${page.kind === 'home' ? 'profile' : 'article'}" />`,
    `<meta property="og:site_name" content="aref.hasan" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${url(lang)}" />`,
    `<meta property="og:locale" content="${lang === 'ar' ? 'ar_AR' : 'en_US'}" />`,
    `<meta property="og:image" content="${origin}${asset(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(title)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  );

  if (page.kind === 'home') {
    const person = {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      inLanguage: lang,
      mainEntity: {
        '@type': 'Person',
        name: profile.name.en,
        alternateName: profile.name.ar,
        url: url('en'),
        description: profile.about[lang][0],
        knowsAbout: profile.interests.map((i) => i.en),
        ...(education.university.en && { affiliation: { '@type': 'CollegeOrUniversity', name: education.university.en } }),
        sameAs: [contact.github, contact.linkedin].filter(Boolean),
      },
    };
    tags.push(`<script type="application/ld+json">${JSON.stringify(person).replace(/</g, '\\u003c')}</script>`);
  }
  return tags.join('\n    ');
}
