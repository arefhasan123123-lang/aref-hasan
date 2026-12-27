import { useEffect, useRef } from 'react';
import { motionOn, useMotion } from '../lib/motion.ts';
import { useRoute } from '../lib/router.tsx';
import { onTilt } from '../lib/tilt.ts';
import type { Engine, Layout, Options, Status, Touch } from './engine.ts';
import { isScene } from './scenes.ts';
import type { FromEngine, ToEngine } from './worker.ts';

/** Blocks of text the network keeps clear of. */
const TEXT = [
  '.hero-title', '.hero-tag', '.hero-row .actions', '.about-text', '.interests', '.featured-head > *', '.featured-body > div', '.tested', '.all-side', '.exhibit-text',
  '.skills header', '.skills .filter', '.groups', '.legend', '.about > h2', '.education > h2', '.degree', '.subjects', '.contact h2', '.contact-intro', '.contact-mail', '.contact-links',
  '.project-head .lead', '.project-head h1', '.facts', '.project-visual figcaption', '.story section', '.try header', '.next a > *', '.missing h1', '.missing p', '.footer',
].join(',');

function measure(box: HTMLElement): Layout {
  const y = scrollY;
  const mark = document.querySelector('.stage')?.getBoundingClientRect();
  return {
    scenes: [...document.querySelectorAll<HTMLElement>('[data-living]')].flatMap((el) => {
      const name = el.dataset.living;
      return isScene(name) ? [{ name, top: el.getBoundingClientRect().top + y }] : [];
    }),
    zones: [...document.querySelectorAll(TEXT)].map((el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (style.position !== 'sticky') return [r.left, r.top + y, r.width, r.height];
      const parent = el.parentElement!, room = parent.getBoundingClientRect(), { paddingTop, paddingBottom } = getComputedStyle(parent);
      return [r.left, room.top + y + parseFloat(paddingTop), r.width, r.height, parseFloat(style.top), room.bottom + y - parseFloat(paddingBottom) - r.height];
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

function startLevel(): number {
  const { hardwareConcurrency: cores = 4, deviceMemory: memory = 4 } = navigator as Navigator & { deviceMemory?: number };
  if (cores <= 2 || memory <= 1) return 1;
  return cores <= 4 || memory <= 3 ? 2 : 3;
}

type Call = <K extends Exclude<keyof Engine, 'stop'>>(call: K, ...args: Parameters<Engine[K]>) => void;
interface Running {
  call: Call;
  stop: () => void;
}
type Way = { thread: 'worker' | 'page'; renderer: Options['renderer'] };
/* Best first: graphics chip in a worker, on the page (older Safari), then plain 2D drawing. */
const WAYS: Way[] = [
  { thread: 'worker', renderer: 'webgl' },
  { thread: 'page', renderer: 'webgl' },
  { thread: 'worker', renderer: 'canvas' },
  { thread: 'page', renderer: 'canvas' },
];

/** Starts the engine one way; calls `failed` if this browser cannot do it. */
function start(box: HTMLElement, { thread, renderer }: Way, failed: () => void): Running {
  const canvas = document.createElement('canvas');
  box.append(canvas);
  const options: Options = { view: viewOf(box), layout: measure(box), renderer, level: startLevel(), scroll: scrollY, running: motionOn() };
  const show = (status: Status) => Object.entries(status).forEach(([key, value]) => (box.dataset[key] = String(value)));
  const clear = () => {
    canvas.remove();
    delete box.dataset.live;
  };
  const give = () => {
    stop();
    failed();
  };
  let stop = clear;

  if (thread === 'worker') {
    if (!('transferControlToOffscreen' in canvas) || typeof Worker === 'undefined') {
      queueMicrotask(give);
      return { call: () => {}, stop: () => stop() };
    }
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const send = (message: ToEngine, transfer: Transferable[] = []) => worker.postMessage(message, transfer);
    stop = () => {
      worker.terminate();
      clear();
    };
    worker.onerror = give;
    worker.onmessage = ({ data }: MessageEvent<FromEngine>) => {
      if (data === 'failed') give();
      else if (data === 'ready') box.dataset.live = '';
      else show(data);
    };
    const surface = canvas.transferControlToOffscreen();
    send({ call: 'start', canvas: surface, options }, [surface]);
    return { call: (call, ...args) => send({ call, args } as ToEngine), stop: () => stop() };
  }

  let engine: Engine | null = null;
  let gone = false;
  stop = () => {
    gone = true;
    engine?.stop();
    clear();
  };
  canvas.addEventListener('webglcontextlost', () => !gone && give());
  void import('./engine.ts').then(({ createEngine }) => {
    if (gone) return;
    engine = createEngine(canvas, options, show);
    if (engine) box.dataset.live = '';
    else give();
  }).catch(() => !gone && give());
  return { call: (call, ...args) => (engine?.[call] as ((...a: unknown[]) => void) | undefined)?.(...args), stop: () => stop() };
}

/** The living background: one canvas behind the whole site. */
export function Living() {
  const box = useRef<HTMLDivElement>(null);
  const engine = useRef<Running | null>(null);
  const { lang, page } = useRoute();
  const moving = useMotion();

  useEffect(() => {
    const el = box.current!;
    let way = 0;
    let retry = 0;
    let since = 0;
    const attempt = () => {
      const mine = WAYS[way];
      if (!mine) return;
      since = performance.now();
      engine.current = start(el, mine, () => {
        engine.current = null;
        // Working for a while and then stopping means the browser took the graphics chip away: try again.
        if (performance.now() - since < 4000) way++;
        clearTimeout(retry);
        retry = window.setTimeout(attempt, way ? 0 : 1200);
      });
    };
    attempt();
    const call: Call = (name, ...args) => engine.current?.call(name, ...args);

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
      clearTimeout(retry);
      engine.current?.stop();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    engine.current?.call('scroll', scrollY);
    engine.current?.call('layout', measure(box.current!));
  }, [lang, page]);
  useEffect(() => engine.current?.call('run', moving), [moving]);

  return <div className="living" ref={box} aria-hidden="true" />;
}
