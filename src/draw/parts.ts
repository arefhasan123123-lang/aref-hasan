/** Everything that is drawn: what it needs to start, what it can be told, and what it tells. */
import type { Options as PictureOptions, Picture } from '../acts/picture.ts';
import type { Hero, Options as MarkOptions } from '../hero/scene.ts';
import type { Surface } from '../lib/surface.ts';
import type { Engine, Options as NetworkOptions, Status } from '../living/engine.ts';

/** Whether a part is drawing right now. */
export interface Moving {
  state: 'moving' | 'resting';
}

export interface Parts {
  network: { options: NetworkOptions; part: Engine; status: Status };
  mark: { options: MarkOptions; part: Hero; status: Moving };
  picture: { options: PictureOptions; part: Picture; status: Moving };
}
export type Kind = keyof Parts;

/** Fetches what a part needs and returns the function that puts it on a canvas. */
export type Loader<K extends Kind> = (
  options: Parts[K]['options'],
) => Promise<(canvas: Surface, tell: (status: Parts[K]['status']) => void) => Promise<Parts[K]['part'] | null>>;

/**
 * What becomes of a part: it is there, this browser cannot do it, the graphics chip was taken
 * away and it has to start again, or its thread no longer answers.
 */
export type Fate = 'ready' | 'cannot' | 'lost' | 'silent';
export type News = Parts[Kind]['status'] | Fate;

export type ToThread =
  | 'there?'
  | { id: number; start: Kind; canvas: OffscreenCanvas; options: unknown }
  | { id: number; call: string; args: unknown[] };
export type FromThread = 'here' | { id: number; news: News };
