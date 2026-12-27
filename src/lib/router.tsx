/**
 * A tiny router: every page is a real, prerendered URL. Links are ordinary <a>
 * elements, and same-site clicks are upgraded to in-page transitions.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { projects, type Lang } from '../data.ts';
import { KEYS } from './keys.ts';
import { motionOn } from './motion.ts';
import { ui, type UI } from '../ui.ts';

export type Page = { kind: 'home' } | { kind: 'project'; slug: string } | { kind: 'missing' };
export interface Route {
  lang: Lang;
  page: Page;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Prefixes a site path with the hosting base folder. */
export const asset = (path: string) => BASE + path;

export function parse(pathname: string): Route {
  let path = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  path = path.replace(/index\.html$/, '').replace(/\/+$/, '');
  const lang: Lang = path === '/ar' || path.startsWith('/ar/') ? 'ar' : 'en';
  if (lang === 'ar') path = path.slice(3);
  if (path === '') return { lang, page: { kind: 'home' } };
  const slug = /^\/projects\/([\w-]+)$/.exec(path)?.[1];
  if (slug && projects.some((p) => p.slug === slug)) return { lang, page: { kind: 'project', slug } };
  return { lang, page: { kind: 'missing' } };
}

export function href(lang: Lang, page: Page = { kind: 'home' }, hash = ''): string {
  const root = BASE + (lang === 'ar' ? '/ar/' : '/');
  return (page.kind === 'project' ? `${root}projects/${page.slug}/` : root) + hash;
}

interface Context extends Route {
  t: UI;
}
const RouteContext = createContext<Context | null>(null);

export function useRoute(): Context {
  const value = useContext(RouteContext);
  if (!value) throw new Error('useRoute outside of <Router>');
  return value;
}

export const rememberLang = (lang: Lang) => {
  try {
    localStorage.setItem(KEYS.lang, lang);
  } catch {
    /* storage can be blocked; the choice then lasts for this visit only */
  }
};

/** Notes how far the page is scrolled, for coming back to it and for loading it anew. */
export const keepPlace = () => history.replaceState({ y: scrollY }, '');

export function Router({ initial, children }: { initial: Route; children: ReactNode }) {
  const [route, setRoute] = useState(initial);

  useEffect(() => {
    history.scrollRestoration = 'manual';
    let shown = location.pathname;

    const show = (url: URL, settle: () => void) => {
      const next = parse(url.pathname);
      shown = url.pathname;
      const swap = () => {
        flushSync(() => setRoute(next));
        document.documentElement.lang = next.lang;
        document.documentElement.dir = next.lang === 'ar' ? 'rtl' : 'ltr';
        settle();
      };
      if (document.startViewTransition && motionOn()) document.startViewTransition(swap);
      else swap();
    };

    const land = (hash: string) => {
      const target = hash ? document.getElementById(hash.slice(1)) : null;
      if (target) target.scrollIntoView({ behavior: 'instant' });
      else scrollTo({ top: 0, behavior: 'instant' });
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.('a');
      if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin) return;
      const url = new URL(link.href);
      if (/\.\w+$/.test(url.pathname) || parse(url.pathname).page.kind === 'missing') return;
      if (url.pathname === location.pathname) {
        if (url.hash) return; // same page: let the browser scroll smoothly
        event.preventDefault();
        scrollTo({ top: 0 });
        history.replaceState(history.state, '', url.pathname);
        return;
      }
      event.preventDefault();

      // Switching language keeps the reader in the same section.
      const sameSpot = link.hasAttribute('data-lang-switch')
        ? [...document.querySelectorAll<HTMLElement>('main section[id]')]
            .filter((s) => s.getBoundingClientRect().top < innerHeight / 2)
            .at(-1)
        : undefined;
      const inside = sameSpot ? -sameSpot.getBoundingClientRect().top / sameSpot.offsetHeight : 0;

      keepPlace();
      history.pushState({ y: 0 }, '', url);
      show(url, () => {
        const section = sameSpot && document.getElementById(sameSpot.id);
        if (section) {
          const top = section.getBoundingClientRect().top + scrollY + inside * section.offsetHeight;
          scrollTo({ top, behavior: 'instant' });
        } else {
          land(url.hash);
          document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
        }
      });
    };

    const onPop = (event: PopStateEvent) => {
      const y = (event.state as { y?: number } | null)?.y;
      if (location.pathname === shown) {
        if (y !== undefined && !location.hash) scrollTo({ top: y });
        return;
      }
      show(new URL(location.href), () => (y === undefined ? land(location.hash) : scrollTo({ top: y, behavior: 'instant' })));
    };

    let timer = 0;
    const onScroll = () => {
      clearTimeout(timer);
      timer = window.setTimeout(keepPlace, 200);
    };

    document.addEventListener('click', onClick);
    addEventListener('popstate', onPop);
    addEventListener('scroll', onScroll, { passive: true });
    const y = (history.state as { y?: number } | null)?.y;
    if (y) scrollTo({ top: y, behavior: 'instant' });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', onClick);
      removeEventListener('popstate', onPop);
      removeEventListener('scroll', onScroll);
    };
  }, []);

  const value = useMemo(() => ({ ...route, t: ui[route.lang] }), [route]);
  return <RouteContext value={value}>{children}</RouteContext>;
}
