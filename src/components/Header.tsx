import { useEffect, useRef, useState } from 'react';
import { asset, href, useRoute } from '../lib/router.tsx';
import { contact, site } from '../data.ts';
import { LiveMark, Wordmark } from './Brand.tsx';
import { LangSwitch } from './LangSwitch.tsx';
import { MotionSwitch } from './MotionSwitch.tsx';

const SECTIONS = ['about', 'work', 'projects', 'skills', 'education', 'contact'] as const;

export function Header() {
  const { lang, page, t } = useRoute();
  const dialog = useRef<HTMLDialogElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [current, setCurrent] = useState('');

  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setScrolled(!entry!.isIntersecting));
    watcher.observe(sentinel.current!);
    return () => watcher.disconnect();
  }, []);

  // Marks the section that crosses the middle of the screen.
  useEffect(() => {
    if (page.kind !== 'home') return;
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setCurrent(e.target.id);
        }
      },
      { rootMargin: '-45% 0px -55% 0px' },
    );
    document.querySelectorAll('main section[id]').forEach((s) => watcher.observe(s));
    return () => watcher.disconnect();
  }, [page, lang]);

  // The phone menu closes itself if the window grows past it.
  useEffect(() => {
    const wide = matchMedia('(min-width: 1024px)');
    const close = () => wide.matches && dialog.current?.close();
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  const active = page.kind === 'home' ? current : '';
  const links = SECTIONS.map((id) => (
    <li key={id}>
      <a
        href={href(lang, undefined, `#${id}`)}
        aria-current={active === id ? 'location' : undefined}
        onClick={() => dialog.current?.close()}
      >
        {t.nav[id]}
      </a>
    </li>
  ));

  return (
    <>
      <div ref={sentinel} className="sentinel" />
      <header className="header" data-scrolled={scrolled}>
        <a className="brand" href={href(lang)} aria-label={`aref.hasan, ${t.home}`}>
          <LiveMark />
          <Wordmark />
        </a>
        <nav className="nav" aria-label={t.mainNav}>
          <ul>{links}</ul>
        </nav>
        <LangSwitch />
        <MotionSwitch />
        <button type="button" className="burger" aria-haspopup="dialog" aria-label={t.menu} onClick={() => dialog.current?.showModal()}>
          <i />
          <i />
        </button>
      </header>
      <dialog ref={dialog} className="menu" aria-label={t.menu}>
        <div className="menu-top">
          <Wordmark />
          <button type="button" className="burger is-open" aria-label={t.closeMenu} onClick={() => dialog.current?.close()}>
            <i />
            <i />
          </button>
        </div>
        <ul>{links}</ul>
        <div className="menu-foot">
          <a href={asset(site.cv[lang])} download>{t.downloadCv}</a>
          {contact.github && <a href={contact.github} target="_blank" rel="me noopener">GitHub</a>}
          {contact.linkedin && <a href={contact.linkedin} target="_blank" rel="me noopener">LinkedIn</a>}
          <MotionSwitch labelled />
        </div>
      </dialog>
    </>
  );
}
