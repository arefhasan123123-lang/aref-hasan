import { useEffect, useRef, useState } from 'react';
import { present } from '../draw/present.ts';
import { canAnimate, whenIdle } from '../lib/device.ts';
import { useMotion } from '../lib/motion.ts';
import { asset } from '../lib/router.tsx';
import { onTilt } from '../lib/tilt.ts';

/** Shows the still render at once, then fades in the live version if the device suits it. */
export function Stage() {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const moving = useMotion();

  // Switching motion off removes the live version; the still image underneath takes over.
  useEffect(() => {
    if (!moving || !canAnimate()) return;
    let stop = () => {};
    const cancel = whenIdle(() => (stop = enliven(box.current!, setLive)));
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

function enliven(box: HTMLElement, setLive: (live: boolean) => void): () => void {
  const listeners = new AbortController();
  const passive = { passive: true, signal: listeners.signal } as const;
  let settle = 0;
  let held = false;
  let visible = true;
  const running = () => visible && !document.hidden;
  const view = () => ({ width: box.clientWidth || 1, height: box.clientHeight || 1, ratio: Math.min(devicePixelRatio || 1, 1.75) });
  const { call, stop } = present(box, 'mark', [{ thread: 'worker', options: () => ({ ...view(), running: running() }) }], {
    ready: () => setLive(true),
    gone: () => setLive(false),
    tell: ({ state }, canvas) => (canvas.dataset.state = state),
  });

  const at = (what: 'point' | 'hit', e: { clientX: number; clientY: number }) =>
    visible && call(what, (e.clientX / innerWidth) * 2 - 1, Math.max(-1, Math.min(1, (e.clientY / innerHeight) * 2 - 1)));
  /** The mark turns towards a finger and settles once it is gone. */
  const letGo = () => {
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      held = false;
      call('point', 0, 0);
    }, 900);
  };
  addEventListener('pointermove', (e) => e.pointerType !== 'touch' && at('point', e), passive);
  addEventListener('pointerdown', (e) => {
    clearTimeout(settle);
    held = true;
    at('point', e);
    at('hit', e);
  }, passive);
  addEventListener('touchmove', (e) => at('point', e.touches[0]!), passive);
  addEventListener('touchend', letGo, passive);
  addEventListener('touchcancel', letGo, passive);
  onTilt((x, y) => visible && !held && call('point', x * 0.9, y * 0.9), listeners.signal);

  const run = () => call('run', running());
  document.addEventListener('visibilitychange', run, passive);
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    run();
  });
  const sizer = new ResizeObserver(() => call('resize', view()));
  watcher.observe(box);
  sizer.observe(box);

  return () => {
    listeners.abort();
    clearTimeout(settle);
    watcher.disconnect();
    sizer.disconnect();
    stop();
  };
}
