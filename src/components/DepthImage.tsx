import { useEffect, useRef, useState } from 'react';
import { ACTS } from '../acts/index.ts';
import { canAnimate } from '../lib/device.ts';
import { useMotion } from '../lib/motion.ts';
import { createPace } from '../lib/pace.ts';
import type { Parallax } from '../lib/parallax.ts';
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
/** What the running picture reads in every frame. */
interface Settings {
  map: boolean;
  strength: number;
  angle: number | undefined;
}

const set = (name: string, widths: number[], type: string) =>
  widths.map((w) => `${asset(`/img/${name}-${w}.${type}`)} ${w}w`).join(', ');

export function DepthImage({ name, alt, sizes, widths = [2000, 1280, 720], tall, priority, map = false, strength = 1, angle }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const settings = useRef<Settings>({ map, strength, angle });
  const [ready, setReady] = useState(false);
  const moving = useMotion();
  const largest = widths[0]!;
  const middle = widths[1] ?? largest;

  useEffect(() => void Object.assign(settings.current, { map, strength, angle }), [map, strength, angle]);
  // Without motion the still picture underneath is all there is.
  useEffect(() => {
    if (moving && canAnimate()) return enliven(box.current!, name, tall, settings.current, setReady);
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

const unit = (v: number) => Math.max(-1, Math.min(1, v));

/** Puts a moving canvas over the picture and runs it while it is on screen. */
function enliven(box: HTMLElement, name: string, tall: Tall | undefined, settings: Settings, setReady: (ready: boolean) => void): () => void {
  const img = box.querySelector('img')!;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let engine: Parallax | null = null;
  let state: 'idle' | 'loading' | 'done' = 'idle';
  let visible = false;
  let gone = false;
  let frame = 0;
  let time = Math.random() * 100;
  const now = { x: 0, y: 0, map: 0 };
  /** Where the visitor leads the camera; without anyone it sways by itself. */
  const lead = { x: 0, y: 0, here: false, hold: 0 };
  /** How the phone is held. */
  const tilt = { x: 0, y: 0 };

  let scale = Math.min(devicePixelRatio, 2);
  const sharpen = (to: number) => {
    scale = to;
    engine?.resize(to);
  };
  const pace = createPace(
    () => scale > 1 && (sharpen(Math.max(1, scale * 0.75)), true),
    () => sharpen(Math.min(devicePixelRatio, 2)),
  );

  const tick = (ms: number) => {
    frame = 0;
    if (!engine || !visible) return;
    frame = requestAnimationFrame(tick);
    const dt = pace.step(ms);
    if (!dt) return;
    time += dt;
    lead.hold += ((lead.here ? 0.18 : 1) - lead.hold) * (1 - Math.exp(-dt * 2));
    const { angle, strength, map } = settings;
    const fixed = angle !== undefined;
    // Two slow waves that never line up again.
    const swayX = (0.34 * Math.sin(time * 0.31) + 0.24 * Math.sin(time * 0.173 + 1.3)) * lead.hold;
    const swayY = (0.36 * Math.sin(time * 0.227 + 0.7) + 0.22 * Math.sin(time * 0.139)) * lead.hold;
    const ease = 1 - Math.exp(-dt * 5.6);
    now.x += ((fixed ? angle : unit(lead.x + tilt.x + swayX)) * strength - now.x) * ease;
    now.y += ((fixed ? 0 : unit(lead.y + tilt.y + swayY)) * strength - now.y) * ease;
    now.map += (Number(map) - now.map) * (1 - Math.exp(-dt * 9));
    engine.draw(now.x * 0.034, now.y * 0.02, now.map, dt);
  };
  const run = () => {
    if (frame || !engine || !visible) return;
    pace.start();
    frame = requestAnimationFrame(tick);
  };

  const start = async () => {
    state = 'loading';
    if (!img.complete) await new Promise((done) => img.addEventListener('load', done, { once: true }));
    if (gone) return;
    const file = tall && img.currentSrc.includes(tall.name) ? tall.name : name;
    // The model on a project page is steered by the visitor, so nothing plays in it.
    const [{ createParallax }, act] = await Promise.all([
      import('../lib/parallax.ts'),
      settings.angle === undefined ? ACTS[name]?.().then((m) => m.default()) : null,
    ]);
    if (gone) return;
    box.append(canvas);
    const made = await createParallax(canvas, img, asset(`/img/${file}-depth.webp`), file, act ?? null).catch(() => null);
    if (gone) return made?.destroy();
    state = 'done';
    engine = made;
    if (!engine) return canvas.remove();
    engine.resize(scale);
    engine.draw(0, 0, 0, 0);
    setReady(true);
    run();
  };

  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    if (visible && state === 'idle') void start();
    run();
  }, { rootMargin: '80px' });
  watcher.observe(box);

  const sizer = new ResizeObserver(() => {
    if (!engine) return;
    engine.resize(scale);
    engine.draw(now.x * 0.034, now.y * 0.02, now.map, 0);
  });
  sizer.observe(box);

  const listeners = new AbortController();
  const passive = { passive: true, signal: listeners.signal } as const;
  const area = box.closest<HTMLElement>('[data-exhibit]') ?? box;
  const follow = (x: number, y: number) => {
    const r = box.getBoundingClientRect();
    Object.assign(lead, { x: unit(((x - r.left) / r.width) * 2 - 1), y: unit(((y - r.top) / r.height) * 2 - 1), here: true });
  };
  const letGo = () => Object.assign(lead, { x: 0, y: 0, here: false });
  area.addEventListener('pointermove', (e) => e.pointerType !== 'touch' && follow(e.clientX, e.clientY), passive);
  area.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && letGo(), passive);
  area.addEventListener('touchmove', (e) => follow(e.touches[0]!.clientX, e.touches[0]!.clientY), passive);
  area.addEventListener('touchend', letGo, passive);
  area.addEventListener('touchcancel', letGo, passive);
  area.addEventListener('pointerdown', (e) => {
    const r = box.getBoundingClientRect();
    engine?.poke((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }, passive);
  onTilt((x, y) => Object.assign(tilt, { x: x * 0.8, y: y * 0.8 }), listeners.signal);
  // Scrolling moves the camera too, so the depth shows without a pointer.
  addEventListener('scroll', () => {
    if (!visible || lead.here || matchMedia('(hover: hover)').matches) return;
    const r = box.getBoundingClientRect();
    const place = unit(((r.top + r.height / 2) / innerHeight) * 2 - 1);
    Object.assign(lead, { x: place * 0.6, y: place });
  }, passive);
  canvas.addEventListener('webglcontextlost', () => {
    setReady(false);
    engine = null;
  }, passive);

  return () => {
    gone = true;
    cancelAnimationFrame(frame);
    watcher.disconnect();
    sizer.disconnect();
    listeners.abort();
    engine?.destroy();
    canvas.remove();
    setReady(false);
  };
}
