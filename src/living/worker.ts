/** Runs the engine away from the page's own thread, so it can never delay a tap or a scroll. */
import { createEngine, type Engine, type Options, type Status } from './engine.ts';

type Calls = Omit<Engine, 'stop'>;
export type ToEngine =
  | { call: 'start'; canvas: OffscreenCanvas; options: Options }
  | { [K in keyof Calls]: { call: K; args: Parameters<Calls[K]> } }[keyof Calls];
export type FromEngine = Status | 'ready' | 'failed';

const say = (message: FromEngine) => postMessage(message);
let engine: Engine | null = null;

addEventListener('message', ({ data }: MessageEvent<ToEngine>) => {
  if (data.call === 'start') {
    try {
      data.canvas.addEventListener('contextlost', () => say('failed'));
      data.canvas.addEventListener('webglcontextlost', () => say('failed'));
      engine = createEngine(data.canvas, data.options, say);
    } catch (error) {
      console.warn(error);
    }
    say(engine ? 'ready' : 'failed');
    return;
  }
  (engine?.[data.call] as ((...args: unknown[]) => void) | undefined)?.(...data.args);
});
