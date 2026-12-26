import { useEffect, useRef, useState } from 'react';
import { canAnimate } from '../lib/device.ts';
import { createParallax, type Parallax } from '../lib/parallax.ts';
import { asset } from '../lib/router.tsx';

interface Props {
  name: string;
  alt: string;
  sizes: string;
  /** Available widths of `name` in public/img. */
  widths?: number[];
  /** Portrait version for narrow screens, with its widths. */
  tall?: { name: string; widths: number[] };
  priority?: boolean;
  /** Show the depth map instead of the picture. */
  map?: boolean;
  /** 1 is the default amount of movement. */
  strength?: number;
  /** Fixed viewing angle from -1 to 1. Without it the pointer or scroll decides. */
  angle?: number;
}

const set = (name: string, widths: number[], type: string) =>
  widths.map((w) => `${asset(`/img/${name}-${w}.${type}`)} ${w}w`).join(', ');

export function DepthImage({ name, alt, sizes, widths = [2000, 1280, 720], tall, priority, map = false, strength = 1, angle }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef({ map, strength, angle, wake: () => {} });
  const [ready, setReady] = useState(false);
  const largest = widths[0]!;
  const middle = widths[1] ?? largest;

  useEffect(() => {
    Object.assign(live.current, { map, strength, angle });
    live.current.wake();
  }, [map, strength, angle]);

  useEffect(() => {
    const el = box.current!;
    if (!canAnimate()) return;
    const canvas = el.querySelector('canvas')!;
    const img = el.querySelector('img')!;
    const hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
    let engine: Parallax | null = null;
    let state: 'idle' | 'loading' | 'done' = 'idle';
    let visible = false;
    let frame = 0;
    const now = { x: 0, y: 0, m: 0 };
    const goal = { x: 0, y: 0 };

    const tick = () => {
      frame = 0;
      if (!engine || !visible) return;
      const s = live.current;
      const x = s.angle ?? goal.x;
      const y = s.angle === undefined ? goal.y : 0;
      const m = s.map ? 1 : 0;
      now.x += (x * s.strength - now.x) * 0.09;
      now.y += (y * s.strength - now.y) * 0.09;
      now.m += (m - now.m) * 0.14;
      engine.draw(now.x * 0.034, now.y * 0.02, now.m);
      const rest = Math.abs(x * s.strength - now.x) + Math.abs(y * s.strength - now.y) + Math.abs(m - now.m);
      if (rest > 0.002) wake();
    };
    const wake = () => {
      frame ||= requestAnimationFrame(tick);
    };
    live.current.wake = wake;

    const start = async () => {
      state = 'loading';
      if (!img.complete) await new Promise((done) => img.addEventListener('load', done, { once: true }));
      const file = tall && img.currentSrc.includes(tall.name) ? tall.name : name;
      engine = await createParallax(canvas, img, asset(`/img/${file}-depth.webp`)).catch(() => null);
      state = 'done';
      if (!engine) return;
      engine.draw(0, 0, 0);
      setReady(true);
      wake();
    };

    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry!.isIntersecting;
      if (visible && state === 'idle') void start();
      if (visible) wake();
    }, { rootMargin: '80px' });
    watcher.observe(el);

    const sizer = new ResizeObserver(() => {
      engine?.resize();
      wake();
    });
    sizer.observe(el);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      goal.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      goal.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      wake();
    };
    const onLeave = () => {
      goal.x = goal.y = 0;
      wake();
    };
    // Touch screens have no pointer to follow, so scrolling moves the camera.
    const onScroll = () => {
      if (!visible) return;
      const r = el.getBoundingClientRect();
      const p = Math.max(-1, Math.min(1, ((r.top + r.height / 2) / innerHeight) * 2 - 1));
      goal.x = p * 0.7;
      goal.y = p;
      wake();
    };
    const area = el.closest<HTMLElement>('[data-exhibit]') ?? el;
    if (hover) {
      area.addEventListener('pointermove', onMove);
      area.addEventListener('pointerleave', onLeave);
    } else {
      addEventListener('scroll', onScroll, { passive: true });
    }
    const onLost = () => setReady(false);
    canvas.addEventListener('webglcontextlost', onLost);

    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      sizer.disconnect();
      area.removeEventListener('pointermove', onMove);
      area.removeEventListener('pointerleave', onLeave);
      removeEventListener('scroll', onScroll);
      canvas.removeEventListener('webglcontextlost', onLost);
      engine?.destroy();
    };
    // The element is keyed by image name, so a new picture remounts it.
  }, [name, tall]);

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
      <canvas aria-hidden="true" />
    </div>
  );
}
