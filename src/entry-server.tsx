import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App.tsx';
import { projects, site, type Lang } from './data.ts';
import { headTags } from './lib/head.ts';
import { KEYS } from './lib/keys.ts';
import { href, type Page, type Route } from './lib/router.tsx';

export { KEYS, site };

export const routes: Route[] = (['en', 'ar'] as Lang[]).flatMap((lang) => [
  { lang, page: { kind: 'home' } as Page },
  ...projects.map((p) => ({ lang, page: { kind: 'project', slug: p.slug } as Page })),
]);
export const missing: Route = { lang: 'en', page: { kind: 'missing' } };
export { href };

export const render = (route: Route, origin: string) => ({
  head: headTags(route, origin),
  html: renderToString(
    <StrictMode>
      <App route={route} />
    </StrictMode>,
  ),
});
