/** Decides whether this visitor gets live WebGL or the still image. Slow devices still get it, with less detail. */
import { motionOn } from './motion.ts';

export function canAnimate(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    motionOn() &&
    !nav.connection?.saveData &&
    (nav.deviceMemory ?? 8) > 1 &&
    (nav.hardwareConcurrency ?? 8) > 2
  );
}

export const whenIdle = (run: () => void): (() => void) => {
  let cancelled = false;
  const start = () => {
    if (cancelled) return;
    if ('requestIdleCallback' in window) requestIdleCallback(() => !cancelled && run(), { timeout: 2500 });
    else setTimeout(() => !cancelled && run(), 400);
  };
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
  return () => {
    cancelled = true;
    removeEventListener('load', start);
  };
};
