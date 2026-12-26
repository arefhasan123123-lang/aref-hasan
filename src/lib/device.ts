/** Decides whether this visitor should get live WebGL or the still image. */
export const prefersCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function canAnimate(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    !prefersCalm() &&
    !nav.connection?.saveData &&
    (nav.deviceMemory ?? 8) > 2 &&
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
