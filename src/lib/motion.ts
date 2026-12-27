/** Whether things may move: the visitor's own choice or, without one, the setting of their device. */
import { useSyncExternalStore } from 'react';
import { KEYS } from './keys.ts';

const listeners = new Set<() => void>();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)');

let choice: 'on' | 'off' | null = null;
try {
  const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEYS.motion);
  if (saved === 'on' || saved === 'off') choice = saved;
} catch {
  /* storage can be blocked */
}

export const motionOn = () => (choice ? choice === 'on' : !calm().matches);

export function setMotion(on: boolean) {
  choice = on ? 'on' : 'off';
  document.documentElement.dataset.motion = choice;
  try {
    localStorage.setItem(KEYS.motion, choice);
  } catch {
    /* the choice then lasts for this visit only */
  }
  listeners.forEach((tell) => tell());
}

function subscribe(tell: () => void) {
  const query = calm();
  listeners.add(tell);
  query.addEventListener('change', tell);
  return () => {
    listeners.delete(tell);
    query.removeEventListener('change', tell);
  };
}
export const useMotion = () => useSyncExternalStore(subscribe, motionOn, () => true);
