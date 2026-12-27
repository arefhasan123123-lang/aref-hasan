/**
 * The drawing thread. Everything that moves on a canvas is drawn in here, away from the
 * page's own thread, so it can never delay a tap or a scroll.
 *
 * There is one for the whole page, not one for each part: Chrome can lock up for good when
 * several threads of the same page talk to a busy graphics chip at once.
 */
import { createEngine } from '../living/engine.ts';
import type { FromThread, Kind, Loader, News, ToThread } from './parts.ts';

/* The network is on every page. The others are fetched when a page shows them. */
const PARTS: { [K in Kind]: Loader<K> } = {
  network: async (options) => (canvas, tell) => createEngine(canvas, options, tell),
  mark: async (options) => {
    const { createHero } = await import('../hero/scene.ts');
    return (canvas, tell) => createHero(canvas, options, tell);
  },
  picture: async (options) => (await import('../acts/picture.ts')).loadPicture(options),
};

type Part = Record<string, ((...args: unknown[]) => void) | undefined>;
const parts = new Map<number, Promise<Part | null>>();
/** Parts get ready one after another, so each of them is on screen as early as possible. */
let line: Promise<unknown> = Promise.resolve();

const say = (message: FromThread) => postMessage(message);

function start(id: number, kind: Kind, canvas: OffscreenCanvas, options: unknown) {
  const tell = (news: News) => say({ id, news });
  for (const event of ['webglcontextlost', 'contextlost']) canvas.addEventListener(event, () => tell('lost'));
  const made = (PARTS[kind] as Loader<Kind>)(options as never)
    .then((create) => {
      const turn = line.then(() => (parts.has(id) ? create(canvas, tell) : null));
      line = turn.catch(() => {});
      return turn as Promise<unknown> as Promise<Part | null>;
    })
    .catch((error: unknown) => (console.warn(error), null));
  parts.set(id, made);
  void made.then((part) => tell(part ? 'ready' : 'cannot'));
}

addEventListener('message', ({ data }: MessageEvent<ToThread>) => {
  if (data === 'there?') return say('here');
  if ('start' in data) return start(data.id, data.start, data.canvas, data.options);
  // Whatever happens while a part is getting ready waits for it, in order.
  const { id, call, args } = data;
  void parts.get(id)?.then((part) => part?.[call]?.(...args));
  if (call === 'stop') parts.delete(id);
});
say('here');
