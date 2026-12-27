/** What is known about the visitor's device before anything has been drawn. */
import { motionOn } from './motion.ts';

/**
 * How strong the device is: 0 weak, 1 middling, 2 good. Safari says nothing about memory and
 * claims two cores on every iPhone, so where memory is missing the device counts as good and
 * the drawing loops find out how fast it really is.
 */
export function strength(): 0 | 1 | 2 {
  const { deviceMemory: memory, hardwareConcurrency: cores = 4 } = navigator as Navigator & { deviceMemory?: number };
  if (memory === undefined) return 2;
  if (memory <= 1 || cores <= 2) return 0;
  return memory <= 3 || cores <= 4 ? 1 : 2;
}

/** Whether this visitor gets the live 3D mark and pictures or the still images. Slow devices still get them, with less detail. */
export function canAnimate(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return motionOn() && !connection?.saveData && strength() > 0;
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
