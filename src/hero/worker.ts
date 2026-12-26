/** Runs the 3D mark away from the page's own thread, so drawing it can never delay a tap or a scroll. */
import { createHero, type View } from './scene.ts';

export type ToWorker =
  | { type: 'start'; canvas: OffscreenCanvas; view: View }
  | { type: 'point'; x: number; y: number }
  | { type: 'show'; visible: boolean }
  | { type: 'resize'; view: View };
export type FromWorker = 'ready' | 'awake' | 'asleep' | 'failed';

const say = (message: FromWorker) => postMessage(message);
let hero: Awaited<ReturnType<typeof createHero>> | undefined;
let visible = true;

addEventListener('message', async ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'start') {
    try {
      hero = await createHero(data.canvas, { ...data.view, onAwake: (awake) => say(awake ? 'awake' : 'asleep') });
      hero.show(visible);
      say('ready');
    } catch {
      say('failed'); // no WebGL, or only a slow software one
    }
  } else if (data.type === 'show') {
    visible = data.visible;
    hero?.show(visible);
  } else if (data.type === 'point') hero?.point(data.x, data.y);
  else hero?.resize(data.view);
});
