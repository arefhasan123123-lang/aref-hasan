import { useEffect, useRef, useState } from 'react';
import { canAnimate, whenIdle } from '../lib/device.ts';
import { asset } from '../lib/router.tsx';
import type { FromWorker, ToWorker } from './worker.ts';

/** Shows the still render at once, then fades in the live version if the device suits it. */
export function Stage() {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!canAnimate() || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return;
    const stage = box.current!;
    let stop = () => {};
    const cancel = whenIdle(() => {
      stop = start(stage, setLive);
    });
    return () => {
      cancel();
      stop();
    };
  }, []);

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
  let visible = true;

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

  const point = (x: number, y: number) => send({ type: 'point', x, y });
  const at = (e: PointerEvent) => point((e.clientX / innerWidth) * 2 - 1, Math.max(-1, Math.min(1, (e.clientY / innerHeight) * 2 - 1)));
  const options = { passive: true, signal: listeners.signal };
  addEventListener('pointermove', (e) => e.pointerType !== 'touch' && visible && at(e), options);
  // A tap makes the mark turn towards the finger, then settle again.
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !visible) return;
    at(e);
    clearTimeout(settle);
    settle = window.setTimeout(() => point(0, 0), 1400);
  }, options);

  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    send({ type: 'show', visible });
  });
  const sizer = new ResizeObserver(() => send({ type: 'resize', view: view() }));

  const surface = canvas.transferControlToOffscreen();
  send({ type: 'start', canvas: surface, view: view() }, [surface]);
  watcher.observe(canvas);
  sizer.observe(canvas);
  return stop;
}
