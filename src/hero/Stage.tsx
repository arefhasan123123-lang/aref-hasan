import { useEffect, useRef, useState } from 'react';
import { canAnimate, whenIdle } from '../lib/device.ts';
import { useMotion } from '../lib/motion.ts';
import { asset } from '../lib/router.tsx';
import { onTilt } from '../lib/tilt.ts';
import type { FromWorker, ToWorker } from './worker.ts';

/** Shows the still render at once, then fades in the live version if the device suits it. */
export function Stage() {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const moving = useMotion();

  // Switching motion off removes the live version; the still image underneath takes over.
  useEffect(() => {
    if (!moving || !canAnimate() || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return;
    const stage = box.current!;
    let stop = () => {};
    const cancel = whenIdle(() => {
      stop = start(stage, setLive);
    });
    return () => {
      cancel();
      stop();
    };
  }, [moving]);

  return (
    <div className="stage" ref={box} data-live={live} aria-hidden="true">
      <picture>
        <source type="image/avif" srcSet={`${asset('/img/mark-800.avif')} 800w, ${asset('/img/mark-1400.avif')} 1400w`} sizes="(max-width: 900px) 110vw, 62vw" />
        <img src={asset('/img/mark-1400.webp')} srcSet={`${asset('/img/mark-800.webp')} 800w, ${asset('/img/mark-1400.webp')} 1400w`} sizes="(max-width: 900px) 110vw, 62vw" alt="" width="1400" height="1400" fetchPriority="high" />
      </picture>
    </div>
  );
}

function start(stage: HTMLElement, setLive: (live: boolean) => void): () => void {
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const send = (message: ToWorker, transfer: Transferable[] = []) => worker.postMessage(message, transfer);
  const view = () => ({ width: canvas.clientWidth || 1, height: canvas.clientHeight || 1, ratio: Math.min(devicePixelRatio, 1.75) });
  const listeners = new AbortController();
  let settle = 0;
  let held = false;
  let visible = true;
  const run = () => send({ type: 'run', on: visible && !document.hidden });

  const stop = () => {
    listeners.abort();
    clearTimeout(settle);
    watcher.disconnect();
    sizer.disconnect();
    worker.terminate();
    canvas.remove();
    setLive(false);
  };
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data === 'failed') stop();
    else if (data === 'ready') setLive(true);
    else canvas.dataset.state = data;
  };
  worker.onerror = stop;

  const at = (type: 'point' | 'hit', e: { clientX: number; clientY: number }) =>
    visible && send({ type, x: (e.clientX / innerWidth) * 2 - 1, y: Math.max(-1, Math.min(1, (e.clientY / innerHeight) * 2 - 1)) });
  /** The mark turns towards a finger and settles once it is gone. */
  const letGo = () => {
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      held = false;
      send({ type: 'point', x: 0, y: 0 });
    }, 900);
  };
  const options = { passive: true, signal: listeners.signal } as const;
  addEventListener('pointermove', (e) => e.pointerType !== 'touch' && at('point', e), options);
  addEventListener('pointerdown', (e) => {
    clearTimeout(settle);
    held = true;
    at('point', e);
    at('hit', e);
  }, options);
  addEventListener('touchmove', (e) => at('point', e.touches[0]!), options);
  addEventListener('touchend', letGo, options);
  addEventListener('touchcancel', letGo, options);
  document.addEventListener('visibilitychange', run, options);
  onTilt((x, y) => visible && !held && send({ type: 'point', x: x * 0.9, y: y * 0.9 }), listeners.signal);

  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    run();
  });
  const sizer = new ResizeObserver(() => send({ type: 'resize', view: view() }));

  const surface = canvas.transferControlToOffscreen();
  send({ type: 'start', canvas: surface, view: view() }, [surface]);
  watcher.observe(canvas);
  sizer.observe(canvas);
  return stop;
}
