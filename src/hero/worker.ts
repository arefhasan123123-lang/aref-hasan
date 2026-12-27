/** Runs the 3D mark away from the page's own thread, so drawing it can never delay a tap or a scroll. */
import { createHero, type View } from './scene.ts';

export type ToWorker =
  | { type: 'start'; canvas: OffscreenCanvas; view: View }
  | { type: 'point' | 'hit'; x: number; y: number }
  | { type: 'run'; on: boolean }
  | { type: 'resize'; view: View };
export type FromWorker = 'ready' | 'moving' | 'resting' | 'failed';

const say = (message: FromWorker) => postMessage(message);
let hero: Awaited<ReturnType<typeof createHero>> | undefined;
let on = true;

addEventListener('message', async ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'start') {
    try {
      data.canvas.addEventListener('webglcontextlost', () => say('failed'));
      hero = await createHero(data.canvas, { ...data.view, onState: (moving) => say(moving ? 'moving' : 'resting') });
      hero.run(on);
      say('ready');
    } catch {
      say('failed'); // no WebGL, or only a slow software one
    }
  } else if (data.type === 'run') {
    on = data.on;
    hero?.run(on);
  } else if (data.type === 'resize') hero?.resize(data.view);
  else hero?.[data.type](data.x, data.y);
});
