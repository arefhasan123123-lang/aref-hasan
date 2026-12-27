/**
 * A project picture with depth. The camera sways by itself and follows the visitor's hand, and
 * the project's own animation plays in the picture.
 * No page in here: it runs in the drawing thread, or on the page itself in older browsers.
 */
import type { Moving } from '../draw/parts.ts';
import { createPace } from '../lib/pace.ts';
import { createParallax, type Blend, type Scene } from '../lib/parallax.ts';
import type { Surface, View } from '../lib/surface.ts';
import { ACTS } from './index.ts';

export interface Look {
  /** Show the depth map instead of the picture. */
  map: boolean;
  /** 1 is the default amount of movement. */
  strength: number;
  /** Fixed viewing angle from -1 to 1. Without it the camera moves by itself. */
  angle: number | undefined;
}
export interface Options {
  /** Name of the project's picture, which is also the name of its animation. */
  name: string;
  /** The file that is shown: some pictures have another one for narrow screens. */
  file: string;
  /** Addresses of the picture and of its depth map. */
  image: string;
  depth: string;
  blend: Blend;
  look: Look;
  view: View;
  running: boolean;
}

/** Fetches a picture and unpacks it, away from the page's own thread where the browser can do that. */
async function load(address: string): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // The page has just shown the same file, so it is already on the device.
    const file = await fetch(address, { cache: 'force-cache' });
    return await createImageBitmap(await file.blob());
  } catch (error) {
    if (typeof Image === 'undefined') throw error;
    const image = new Image();
    image.src = address;
    await image.decode();
    return image;
  }
}

/** Fetches everything a picture needs and returns the function that puts it on a canvas. */
export async function loadPicture(options: Options) {
  const [image, depth, act] = await Promise.all([
    load(options.image),
    load(options.depth),
    // The model on a project page is steered by the visitor, so nothing plays in it.
    options.look.angle === undefined ? ACTS[options.name]?.().then((m) => m.default()) : undefined,
  ]);
  return (canvas: Surface, tell: (status: Moving) => void) => createPicture(canvas, { ...options, image, depth, act: act ?? null }, tell);
}

const unit = (v: number) => Math.max(-1, Math.min(1, v));

async function createPicture(canvas: Surface, options: Omit<Options, keyof Scene> & Scene, tell: (status: Moving) => void) {
  let { look, view } = options;
  const parallax = await createParallax(canvas, options, view);
  if (!parallax) return null;
  let running = false;
  let frame = 0;
  let time = Math.random() * 100;
  const now = { x: 0, y: 0, map: Number(look.map) };
  /** Where the visitor leads the camera; without anyone it sways by itself. */
  const lead = { x: 0, y: 0, here: false, hold: 0 };
  /** How the phone is held. */
  let tilt = { x: 0, y: 0 };

  const draw = (dt: number) => parallax.draw(now.x * 0.034, now.y * 0.02, now.map, dt);
  let sharpness = 1;
  const sharpen = (to: number) => {
    sharpness = to;
    parallax.resize({ ...view, ratio: Math.max(1, view.ratio * to) });
  };
  const pace = createPace(
    () => view.ratio * sharpness > 1 && (sharpen(sharpness * 0.75), true),
    () => sharpen(1),
  );

  const tick = (ms: number) => {
    frame = requestAnimationFrame(tick);
    const dt = pace.step(ms);
    if (!dt) return;
    time += dt;
    lead.hold += ((lead.here ? 0.18 : 1) - lead.hold) * (1 - Math.exp(-dt * 2));
    const { angle, strength, map } = look;
    const fixed = angle !== undefined;
    // Two slow waves that never line up again.
    const swayX = (0.34 * Math.sin(time * 0.31) + 0.24 * Math.sin(time * 0.173 + 1.3)) * lead.hold;
    const swayY = (0.36 * Math.sin(time * 0.227 + 0.7) + 0.22 * Math.sin(time * 0.139)) * lead.hold;
    const ease = 1 - Math.exp(-dt * 5.6);
    now.x += ((fixed ? angle : unit(lead.x + tilt.x + swayX)) * strength - now.x) * ease;
    now.y += ((fixed ? 0 : unit(lead.y + tilt.y + swayY)) * strength - now.y) * ease;
    now.map += (Number(map) - now.map) * (1 - Math.exp(-dt * 9));
    draw(dt);
  };
  const run = (on: boolean) => {
    if (on === running) return;
    running = on;
    tell({ state: on ? 'moving' : 'resting' });
    if (!on) return cancelAnimationFrame(frame);
    pace.start();
    frame = requestAnimationFrame(tick);
  };

  draw(0);
  run(options.running);

  return {
    look(next: Look) {
      look = next;
    },
    /** Where the pointer or the finger is, from -1 to 1 on each axis, or how far the page has been scrolled past. */
    lead(x: number, y: number, here: boolean) {
      Object.assign(lead, { x: unit(x), y: unit(y), here });
    },
    tilt(x: number, y: number) {
      tilt = { x: x * 0.8, y: y * 0.8 };
    },
    /** The visitor touched the picture here, from 0 to 1. */
    poke: parallax.poke,
    run,
    resize(next: View) {
      view = next;
      sharpen(sharpness);
      draw(0);
    },
    stop() {
      run(false);
      parallax.destroy();
    },
  };
}
export type Picture = NonNullable<Awaited<ReturnType<typeof createPicture>>>;
