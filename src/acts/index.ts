/** One animation for every project picture, by file name. Each is loaded only when its picture comes into view. */
import type { Act } from './paint.ts';

export const ACTS: Record<string, () => Promise<{ default: () => Act }>> = {
  campus: () => import('./campus.ts'),
  parking: () => import('./parking.ts'),
  mimo: () => import('./mimo.ts'),
  depth: () => import('./depth.ts'),
  virus: () => import('./virus.ts'),
};
