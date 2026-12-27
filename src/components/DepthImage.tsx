import { useEffect, useRef, useState } from 'react';
import type { Look } from '../acts/picture.ts';
import { present, type Drawing } from '../draw/present.ts';
import { canAnimate } from '../lib/device.ts';
import { useMotion } from '../lib/motion.ts';
import { asset } from '../lib/router.tsx';
import { onTilt } from '../lib/tilt.ts';

interface Tall {
  name: string;
  widths: number[];
}
interface Props {
  name: string;
  alt: string;
  sizes: string;
  /** Available widths of `name` in public/img. */
  widths?: number[];
  /** Portrait version for narrow screens, with its widths. */
  tall?: Tall;
  priority?: boolean;
  /** Show the depth map instead of the picture. */
  map?: boolean;
  /** 1 is the default amount of movement. */
  strength?: number;
  /** Fixed viewing angle from -1 to 1. Without it the camera sways, and follows the pointer or the finger. */
  angle?: number;
}

const set = (name: string, widths: number[], type: string) =>
  widths.map((w) => `${asset(`/img/${name}-${w}.${type}`)} ${w}w`).join(', ');

export function DepthImage({ name, alt, sizes, widths = [2000, 1280, 720], tall, priority, map = false, strength = 1, angle }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const look = useRef<Look>({ map, strength, angle });
  const live = useRef<ReturnType<typeof enliven> | null>(null);
  const [ready, setReady] = useState(false);
  const moving = useMotion();
  const largest = widths[0]!;
  const middle = widths[1] ?? largest;

  useEffect(() => {
    look.current = { map, strength, angle };
    live.current?.look();
  }, [map, strength, angle]);
  // Without motion the still picture underneath is all there is.
  useEffect(() => {
    if (!moving || !canAnimate()) return;
    const mine = (live.current = enliven(box.current!, name, tall, look, setReady));
    return () => {
      live.current = null;
      mine.stop();
    };
  }, [name, tall, moving]);

  return (
    <div className="depth" ref={box} data-live={ready}>
      <picture>
        {tall && <source media="(max-width: 700px)" type="image/avif" srcSet={set(tall.name, tall.widths, 'avif')} sizes="100vw" />}
        {tall && <source media="(max-width: 700px)" type="image/webp" srcSet={set(tall.name, tall.widths, 'webp')} sizes="100vw" />}
        <source type="image/avif" srcSet={set(name, widths, 'avif')} sizes={sizes} />
        <img
          src={asset(`/img/${name}-${middle}.webp`)}
          srcSet={set(name, widths, 'webp')}
          sizes={sizes}
          alt={alt}
          width={largest}
          height={name === 'campus' ? largest / 2 : (largest * 5) / 8}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
        />
      </picture>
    </div>
  );
}

/* ── Who may move ───────────────────────────────────────────────────────── */
/** Chrome lets one thread hold four graphics contexts. The network and the 3D mark take one each. */
const SEATS = 2;
interface Guest {
  /** How much of the picture is on screen, from 0 to 1. */
  seen: number;
  seated: boolean;
  play(): void;
  rest(): void;
}
const guests = new Set<Guest>();

/** Gives the seats to the pictures that are seen best. One out of sight keeps its seat until another needs it. */
function seat() {
  const best = [...guests].sort((a, b) => b.seen - a.seen);
  for (const guest of best.filter((g) => g.seen && !g.seated)) {
    const seated = best.filter((g) => g.seated);
    if (seated.length >= SEATS) {
      const last = seated.at(-1)!;
      if (guest.seen < last.seen + (last.seen && 0.2)) return; // not worth it, and it would go back and forth
      last.seated = false;
      last.rest();
    }
    guest.seated = true;
    guest.play();
  }
}

/** Puts a moving canvas over the picture while it is on screen, and passes on what the visitor does. */
function enliven(box: HTMLElement, name: string, tall: Tall | undefined, look: { current: Look }, setReady: (ready: boolean) => void) {
  const img = box.querySelector('img')!;
  const listeners = new AbortController();
  const passive = { passive: true, signal: listeners.signal } as const;
  let drawing: Drawing<'picture'> | null = null;
  let shown = '';
  const running = () => guest.seen > 0 && !document.hidden;
  const file = () => (tall && img.currentSrc.includes(tall.name) ? tall.name : name);
  const view = () => ({ width: box.clientWidth || 1, height: box.clientHeight || 1, ratio: Math.min(devicePixelRatio || 1, 2) });

  const options = () => {
    const style = getComputedStyle(box);
    const share = (property: string, otherwise: number) => parseFloat(style.getPropertyValue(property)) || otherwise;
    return {
      name, file: shown, image: img.currentSrc, depth: asset(`/img/${shown}-depth.webp`),
      blend: { low: share('--low', 0), high: share('--high', 1), dim: share('--dim', 0) },
      look: look.current, view: view(), running: running(),
    };
  };
  const begin = () => {
    if (drawing || !guest.seated) return;
    shown = file();
    drawing = present(box, 'picture', [{ thread: 'worker', options }, { thread: 'page', options }], {
      ready: () => setReady(true),
      gone: () => setReady(false),
      tell: ({ state }, canvas) => (canvas.dataset.state = state),
    });
  };
  const guest: Guest = {
    seen: 0,
    seated: false,
    play() {
      if (img.complete) begin();
    },
    rest() {
      drawing?.stop();
      drawing = null;
    },
  };
  guests.add(guest);
  img.addEventListener('load', () => {
    if (drawing && shown !== file()) guest.rest(); // the phone was turned, and there is another picture for that
    begin();
  }, passive);

  const watcher = new IntersectionObserver(([entry]) => {
    guest.seen = entry!.isIntersecting ? Math.max(0.01, entry!.intersectionRatio) : 0;
    drawing?.call('run', running());
    seat();
  }, { rootMargin: '80px', threshold: Array.from({ length: 11 }, (_, i) => i / 10) });
  watcher.observe(box);
  document.addEventListener('visibilitychange', () => drawing?.call('run', running()), passive);
  const sizer = new ResizeObserver(() => drawing?.call('resize', view()));
  sizer.observe(box);

  const area = box.closest<HTMLElement>('[data-exhibit]') ?? box;
  const follow = (x: number, y: number) => {
    const r = box.getBoundingClientRect();
    drawing?.call('lead', ((x - r.left) / r.width) * 2 - 1, ((y - r.top) / r.height) * 2 - 1, true);
  };
  const letGo = () => drawing?.call('lead', 0, 0, false);
  let touched = false;
  area.addEventListener('pointermove', (e) => e.pointerType !== 'touch' && follow(e.clientX, e.clientY), passive);
  area.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && letGo(), passive);
  area.addEventListener('touchmove', (e) => {
    touched = true;
    follow(e.touches[0]!.clientX, e.touches[0]!.clientY);
  }, passive);
  for (const end of ['touchend', 'touchcancel'] as const) {
    area.addEventListener(end, () => {
      touched = false;
      letGo();
    }, passive);
  }
  area.addEventListener('pointerdown', (e) => {
    const r = box.getBoundingClientRect();
    drawing?.call('poke', (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }, passive);
  onTilt((x, y) => guest.seen && drawing?.call('tilt', x, y), listeners.signal);
  // Scrolling moves the camera too, so the depth shows without a pointer.
  addEventListener('scroll', () => {
    if (!guest.seen || touched || matchMedia('(hover: hover)').matches) return;
    const r = box.getBoundingClientRect();
    const place = ((r.top + r.height / 2) / innerHeight) * 2 - 1;
    drawing?.call('lead', Math.max(-1, Math.min(1, place)) * 0.6, place, false);
  }, passive);

  return {
    /** The way of looking at it has changed. */
    look: () => drawing?.call('look', look.current),
    stop() {
      watcher.disconnect();
      sizer.disconnect();
      listeners.abort();
      guests.delete(guest);
      guest.rest();
      seat();
    },
  };
}
