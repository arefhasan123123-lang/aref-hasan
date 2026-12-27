import { useEffect, useRef } from 'react';
import { present, type Drawing, type Way } from '../draw/present.ts';
import { strength } from '../lib/device.ts';
import { motionOn, useMotion } from '../lib/motion.ts';
import { useRoute } from '../lib/router.tsx';
import { onTilt } from '../lib/tilt.ts';
import type { Layout, Touch } from './engine.ts';
import { isScene } from './scenes.ts';

/** Blocks of text the network keeps clear of. */
const TEXT = [
  '.hero-title', '.hero-tag', '.hero-row .actions', '.about-text', '.interests', '.featured-head > *', '.featured-body > div', '.tested', '.all-side', '.exhibit-text',
  '.skills header', '.skills .filter', '.groups', '.legend', '.about > h2', '.education > h2', '.degree', '.subjects', '.contact h2', '.contact-intro', '.contact-mail', '.contact-links',
  '.back', '.project-head .lead', '.project-head h1', '.facts', '.project-visual figcaption', '.story section', '.try header', '.next a > *', '.missing h1', '.missing p', '.footer',
].join(',');

function measure(box: HTMLElement): Layout {
  const y = scrollY;
  const mark = document.querySelector('.stage')?.getBoundingClientRect();
  const words = document.createRange();
  return {
    scenes: [...document.querySelectorAll<HTMLElement>('[data-living]')].flatMap((el) => {
      const name = el.dataset.living;
      return isScene(name) ? [{ name, top: el.getBoundingClientRect().top + y }] : [];
    }),
    end: document.documentElement.scrollHeight - innerHeight,
    zones: [...document.querySelectorAll(TEXT)].map((el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      words.selectNodeContents(el);
      const { left, width } = words.getBoundingClientRect(); // often narrower than the box they stand in
      if (style.position !== 'sticky') return [left, r.top + y, width, r.height];
      const parent = el.parentElement!, room = parent.getBoundingClientRect(), { paddingTop, paddingBottom } = getComputedStyle(parent);
      return [left, room.top + y + parseFloat(paddingTop), width, r.height, parseFloat(style.top), room.bottom + y - parseFloat(paddingBottom) - r.height];
    }),
    fixed: [...document.querySelectorAll('.header .brand, .header .nav, .header .lang')].map((el) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top + 10, r.width, Math.max(0, r.height - 20)];
    }),
    mark: mark ? [mark.left + mark.width / 2, mark.top + y + mark.height / 2, mark.width] : null,
    dots: [...document.querySelectorAll('.period')].map((el) => {
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + y + r.height / 2];
    }),
    mirrored: getComputedStyle(box).direction === 'rtl',
  };
}

const viewOf = (box: HTMLElement) => ({ width: box.clientWidth || innerWidth, height: box.clientHeight || innerHeight, ratio: devicePixelRatio || 1 });

/* Best first: the graphics chip, in the drawing thread or on the page itself (older Safari), then plain 2D drawing. */
const ways = (box: HTMLElement): Way<'network'>[] =>
  ([['worker', 'webgl'], ['page', 'webgl'], ['worker', 'canvas'], ['page', 'canvas']] as const).map(([thread, renderer]) => ({
    thread,
    options: () => ({ view: viewOf(box), layout: measure(box), renderer, level: strength() + 1, scroll: scrollY, running: motionOn() }),
  }));

/** The living background: one canvas behind the whole site. */
export function Living() {
  const box = useRef<HTMLDivElement>(null);
  const network = useRef<Drawing<'network'> | null>(null);
  const { lang, page } = useRoute();
  const moving = useMotion();

  useEffect(() => {
    const el = box.current!;
    const { call, stop } = (network.current = present(el, 'network', ways(el), {
      ready: () => {
        el.dataset.live = '';
        if (document.hidden) call('pause', true);
      },
      gone: () => delete el.dataset.live,
      tell: (status) => Object.entries(status).forEach(([key, value]) => (el.dataset[key] = String(value))),
    }));

    // Movements are sent at most once per frame.
    let frame = 0;
    let moved: [number, number] | null = null;
    let tilted: [number, number] | null = null;
    let scrolled = false;
    const flush = () => {
      frame = 0;
      if (scrolled) call('scroll', scrollY);
      if (moved) call('touch', 'move', ...moved);
      if (tilted) call('tilt', ...tilted);
      scrolled = false;
      moved = tilted = null;
    };
    const soon = () => (frame ||= requestAnimationFrame(flush));
    const touch = (kind: Touch, x: number, y: number) => {
      if (kind !== 'move') return call('touch', kind, x, y);
      moved = [x, y];
      soon();
    };

    const listeners = new AbortController();
    const passive = { passive: true, signal: listeners.signal } as const;
    addEventListener('scroll', () => {
      scrolled = true;
      soon();
    }, passive);
    addEventListener('pointermove', (e) => e.pointerType !== 'touch' && touch('move', e.clientX, e.clientY), passive);
    addEventListener('pointerdown', (e) => touch('press', e.clientX, e.clientY), passive);
    addEventListener('pointerup', (e) => touch(e.pointerType === 'touch' ? 'lift' : 'release', e.clientX, e.clientY), passive);
    // Touch events keep coming while the page scrolls under the finger; passive listeners never hold the scroll back.
    addEventListener('touchmove', (e) => touch('move', e.touches[0]!.clientX, e.touches[0]!.clientY), passive);
    addEventListener('touchend', (e) => !e.touches.length && touch('lift', e.changedTouches[0]!.clientX, e.changedTouches[0]!.clientY), passive);
    addEventListener('touchcancel', () => touch('leave', 0, 0), passive);
    document.documentElement.addEventListener('mouseleave', () => touch('leave', 0, 0), passive);
    document.addEventListener('visibilitychange', () => call('pause', document.hidden), passive);
    onTilt((x, y) => {
      tilted = [x, y];
      soon();
    }, listeners.signal);

    let measuring = 0;
    const remeasure = () => {
      measuring ||= requestAnimationFrame(() => {
        measuring = 0;
        call('layout', measure(el));
      });
    };
    let size = '';
    const sizer = new ResizeObserver(() => {
      const view = viewOf(el);
      const next = JSON.stringify(view);
      if (next !== size) call('resize', view);
      size = next;
      remeasure();
    });
    size = JSON.stringify(viewOf(el));
    sizer.observe(el);
    sizer.observe(document.body);
    void document.fonts?.ready.then(remeasure);

    return () => {
      listeners.abort();
      sizer.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(measuring);
      stop();
      network.current = null;
    };
  }, []);

  useEffect(() => {
    network.current?.call('scroll', scrollY);
    network.current?.call('layout', measure(box.current!));
  }, [lang, page]);
  useEffect(() => network.current?.call('run', moving), [moving]);

  return <div className="living" ref={box} aria-hidden="true" />;
}
