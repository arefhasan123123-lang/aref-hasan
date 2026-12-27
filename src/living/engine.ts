/**
 * Runs the living background: reads the page's layout and the visitor's hand,
 * moves the network, and keeps the picture within what the device can draw.
 * No DOM in here: it runs in a worker, or on the page itself in older browsers.
 */
import { createBodies, drawOrbits } from './bodies.ts';
import { Batch, ink } from './batch.ts';
import { createFlatRenderer } from './flat.ts';
import { createRenderer, MAX_ZONES, type Look } from './gl.ts';
import { DOT } from '../lib/monogram.ts';
import { fit as fitCanvas, type Surface, type View } from '../lib/surface.ts';
import { createNetwork } from './network.ts';
import { random, simplex } from './noise.ts';
import { SCENES, type Scene, type SceneName } from './scenes.ts';
import { build, figure, type Built, type FigureName } from './shapes.ts';
import { clamp, smooth, type Aim, type Stand, type World } from './world.ts';

/** Measured on the page, in page coordinates. */
export interface Layout {
  scenes: { name: SceneName; top: number }[];
  /** How far the page can be scrolled. */
  end: number;
  /**
   * Text to keep clear: x, y, width, height. Text that sticks to the screen while its section
   * goes by also says how far below the top it sticks, and the last y it can have.
   */
  zones: [x: number, y: number, width: number, height: number, stick?: number, last?: number][];
  /** The same for the header, which stays on screen. */
  fixed: [number, number, number, number][];
  /** Middle and width of the 3D mark. */
  mark: [number, number, number] | null;
  /** The blue dots that end a title; ripples start there. */
  dots: [number, number][];
  mirrored: boolean;
}
export interface Options {
  view: View;
  layout: Layout;
  renderer: 'webgl' | 'canvas';
  /** Where to start on the scale of LEVELS below. */
  level: number;
  scroll: number;
  running: boolean;
}
export interface Status {
  state: 'running' | 'still' | 'paused';
  mode: 'idle' | 'interactive';
  level: number;
  fps: number;
  renderer: 'webgl' | 'canvas';
  nodes: number;
  links: number;
  stray: number;
  figure: string;
}
export type Touch = 'move' | 'press' | 'release' | 'lift' | 'leave';

/* From an old phone to a desktop: nodes, swarm, dust, sharpness, solids, glass, frames a second. */
const LEVELS = [
  { nodes: 70, swarm: 12, dust: 160, ratio: 1, solids: 1, facets: false, pace: 30 },
  { nodes: 110, swarm: 20, dust: 420, ratio: 1.25, solids: 2, facets: false, pace: 60 },
  { nodes: 160, swarm: 30, dust: 900, ratio: 1.6, solids: 3, facets: true, pace: 60 },
  { nodes: 210, swarm: 40, dust: 1500, ratio: 2, solids: 4, facets: true, pace: 60 },
  { nodes: 280, swarm: 56, dust: 2600, ratio: 2, solids: 6, facets: true, pace: 60 },
] as const;

const TAU = Math.PI * 2;

export async function createEngine(
  canvas: Surface,
  options: Options,
  tell: (status: Status) => void,
) {
  const webgl = options.renderer === 'webgl';
  let { view, layout, scroll, running } = options;
  let level = webgl ? clamp(options.level, 0, LEVELS.length - 1) : Math.min(options.level, 1);
  const sharp = (): View => ({ ...view, ratio: Math.min(view.ratio, LEVELS[level]!.ratio) });
  fitCanvas(canvas, sharp());
  const renderer = webgl ? await createRenderer(canvas) : createFlatRenderer(canvas);
  if (!renderer) return null;

  const chance = random(Date.now());
  const network = createNetwork();
  const bodies = createBodies();
  const batch = new Batch();
  let seenScroll = scroll;

  const look: Look = { sea: 0, haze: 0, dust: 0, dustCount: 0, zones: new Float32Array(MAX_ZONES * 4), zoneCount: 0 };
  const world: World = {
    width: view.width, height: view.height, focal: 1000, time: 40 + chance() * 200, dt: 0,
    lean: { x: 0, y: 0 },
    hand: { x: 0, y: 0, vx: 0, vy: 0, grip: 0, reach: 180, gather: 0 },
    waves: [], lamp: { x: 0, y: 0, z: 0, power: 1 }, glow: 0, shift: 0,
    calm(x, y) {
      let c = 1;
      const z = look.zones;
      for (let i = 0; i < look.zoneCount; i++) {
        const u = Math.abs(x - z[i * 4]!) - z[i * 4 + 2]!, v = Math.abs(y - z[i * 4 + 1]!) - z[i * 4 + 3]!;
        const d = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
        const t = 0.13 + 0.87 * smooth((d + 6) / 82);
        if (t < c) c = t;
      }
      return c;
    },
  };

  /* ── Size and quality ─────────────────────────────────────────────────── */
  let figures = new Map<FigureName, Built>();
  let nodes = 0;
  const built = (name: FigureName) => {
    let f = figures.get(name);
    if (!f) figures.set(name, (f = build(name, nodes)));
    return f;
  };
  const fit = () => {
    const l = LEVELS[level]!;
    const { width, height } = view;
    const room = clamp(Math.sqrt((width * height) / 1_300_000), 0.6, 1.15);
    const next = Math.round(l.nodes * room);
    if (next !== nodes) {
      nodes = next;
      figures = new Map();
    }
    network.size(nodes, Math.round(l.swarm * room));
    look.dustCount = Math.round(l.dust * clamp(room * 1.05, 0.55, 1.15));
    world.width = width;
    world.height = height;
    world.focal = clamp(Math.max(width, height) * 1.05, 820, 1500);
    world.hand.reach = clamp(Math.min(width, height) * 0.34, 130, 250);
    renderer.resize(sharp());
  };

  /* ── Scenes ───────────────────────────────────────────────────────────── */
  interface Act {
    from: FigureName;
    to: FigureName;
    at: number;
    /** The other figures, the one not seen for the longest time first. */
    queue: FigureName[];
  }
  const HOLD = 9;
  const CHANGE = 5.5;
  const acts = new Map<SceneName, Act>();
  const act = (name: SceneName): Act => {
    const { figures: list }: Scene = SCENES[name];
    let a = acts.get(name);
    if (!a) acts.set(name, (a = { from: list[0]!, to: list[0]!, at: Infinity, queue: list.slice(1).sort(() => chance() - 0.5) }));
    if (list.length < 2) return a;
    if (a.at === Infinity) a.at = world.time + HOLD + chance() * 4;
    if (world.time > a.at + CHANGE) a = Object.assign(a, { from: a.to, at: Infinity });
    if (a.from === a.to) {
      // Never the same order, and still nothing comes back while others have not been seen yet.
      const [next] = a.queue.splice(Math.floor(chance() * Math.min(2, a.queue.length)), 1);
      a.queue.push(a.from);
      a.to = next!;
    }
    return a;
  };

  /** Finds the scene at the middle of the screen, and how far it has turned into the next one. */
  const progress = () => {
    const { scenes } = layout;
    const middle = scroll + view.height * 0.5;
    const span = view.height * 0.72;
    // Where a scene has fully arrived. The last ones may have to be there earlier, because the page ends.
    const arrived = (top: number) => Math.min(top + span / 2, layout.end + view.height * 0.5);
    let i = 0;
    while (i < scenes.length - 1 && middle >= arrived(scenes[i + 1]!.top)) i++;
    const after = scenes[i + 1];
    const mix = after ? clamp(1 - (arrived(after.top) - middle) / span) : 0;
    return { here: scenes[i]?.name ?? 'story', next: (mix > 0 && after?.name) || (scenes[i]?.name ?? 'story'), mix };
  };

  /** Turns a page position into a screen position from the middle. */
  const onScreen = (x: number, y: number): [number, number] => [x - view.width / 2, y - scroll - view.height / 2];

  const place = (name: SceneName) => {
    const scene: Scene = SCENES[name];
    const { width, height } = view;
    const small = Math.min(width, height);
    const t = world.time;
    let [x, y, r] = height <= width || width >= 1024 ? scene.wide : width < 760 ? scene.narrow : scene.tablet ?? scene.narrow;
    x *= width * (layout.mirrored ? -1 : 1);
    // A figure comes in with its section: its middle never rises above the section's upper edge.
    y = Math.max(y * height, (layout.scenes.find((s) => s.name === name)?.top ?? 0) - scroll - height / 2);
    r *= small;
    if (scene.aroundMark && layout.mark) {
      [x, y] = onScreen(layout.mark[0], layout.mark[1]);
      r = layout.mark[2] * 0.47;
    }
    return {
      x: x + small * 0.018 * Math.sin(t * 0.19) + small * 0.012 * Math.sin(t * 0.113 + 2),
      y: y + small * 0.018 * Math.sin(t * 0.157 + 1),
      r: r * (1 + 0.035 * simplex(t * 0.11, 3, 0)),
    };
  };
  const pose = (name: FigureName, at: { x: number; y: number; r: number }): Stand => {
    const { spin = 0, sway = 0, pitch = 0, roll = 0 } = figure(name);
    const t = world.time;
    const yaw = spin * t + sway * (0.75 * Math.sin(t * 0.17) + 0.6 * simplex(t * 0.06, 8, 0));
    const p = pitch + 0.16 * simplex(t * 0.07, 0, 5);
    const q = roll * (layout.mirrored ? -1 : 1) + 0.13 * simplex(t * 0.05, 1, 9);
    const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(p), Math.sin(p), Math.cos(q), Math.sin(q)];
    const r = at.r;
    return {
      built: built(name),
      turn: Float32Array.of(
        (cr * cy - sr * sp * sy) * r, -sr * cp * r, (cr * sy + sr * sp * cy) * r,
        (sr * cy + cr * sp * sy) * r, cr * cp * r, (sr * sy - cr * sp * cy) * r,
        -cp * sy * r, sp * r, cp * cy * r,
      ),
      size: r, x: at.x, y: at.y, z: -r * 0.12,
    };
  };
  const aim = (name: SceneName): Aim => {
    const at = place(name);
    const a = act(name);
    const mix = clamp((world.time - a.at) / CHANGE);
    return { from: pose(a.from, at), to: mix > 0 ? pose(a.to, at) : pose(a.from, at), mix };
  };

  /* ── The visitor's hand, and the light that wanders when nobody is there ── */
  const hand = world.hand;
  /** Where the visitor points, and when they last did. */
  const visitor = { x: 0, y: 0, last: -99, held: -1 };
  let guest = false;
  let nextRipple = world.time + 3.2;
  const ripple = (x: number, y: number, power: number) => {
    world.waves.push({ x, y, radius: 4, power });
    if (world.waves.length > 4) world.waves.shift();
  };
  const reachOut = (centre: Stand) => {
    const { dt, time } = world;
    const visiting = visitor.held >= 0 || time - visitor.last < 2.4;
    if (visiting && !guest) {
      guest = true;
      Object.assign(hand, { x: visitor.x, y: visitor.y, vx: 0, vy: 0, grip: 0 });
    } else if (!visiting && hand.grip < 0.03) guest = false;

    let { x, y } = visitor;
    if (!guest) {
      // Idle: a small light strays around the figure and the nodes lean towards it.
      const a = time * 0.29 + simplex(time * 0.09, 40, 0) * 2.4;
      const r = centre.size * (1.05 + 0.4 * Math.sin(time * 0.17));
      x = centre.x + Math.sin(a) * Math.min(r, world.width * 0.44);
      y = centre.y + Math.sin(a * 1.37 + 0.8) * Math.min(r * 0.8, world.height * 0.4);
      if (hand.grip < 0.03) [hand.x, hand.y] = [x, y];
    }
    const follow = 1 - Math.exp(-dt * (guest ? 17 : 5));
    const [px, py] = [hand.x, hand.y];
    hand.x += (x - hand.x) * follow;
    hand.y += (y - hand.y) * follow;
    if (dt) {
      const ease = 1 - Math.exp(-dt * 9);
      hand.vx += ((hand.x - px) / dt - hand.vx) * ease;
      hand.vy += ((hand.y - py) / dt - hand.vy) * ease;
    }
    const grip = guest ? (visiting ? 1 : 0) : 0.2;
    hand.grip += (grip - hand.grip) * (1 - Math.exp(-dt * (guest ? (visiting ? 8 : 2.6) : 1)));
    // Hold still for a moment and the network gathers under the finger; letting go releases it.
    const gather = visitor.held >= 0 ? smooth((time - visitor.held - 0.32) / 0.9) : 0;
    hand.gather += (gather - hand.gather) * (1 - Math.exp(-dt * 8));
  };

  /* ── One frame ────────────────────────────────────────────────────────── */
  let born = world.time;
  let tilt = { x: 0, y: 0 };
  let figureName = '';
  const reading = (dt: number) => {
    look.zoneCount = 0;
    const keep = (x: number, top: number, w: number, h: number) => {
      if (top > view.height + 80 || top + h < -80 || look.zoneCount === MAX_ZONES) return;
      look.zones.set([x + w / 2 - view.width / 2, top + h / 2 - view.height / 2, w / 2, h / 2], look.zoneCount++ * 4);
    };
    for (const [x, y, w, h] of layout.fixed) keep(x, y, w, h);
    for (const [x, y, w, h, stick, end] of layout.zones) keep(x, (stick === undefined ? y : Math.min(Math.max(y, scroll + stick), end!)) - scroll, w, h);
    const jump = scroll - seenScroll;
    seenScroll = scroll;
    world.shift = Math.abs(jump) > view.height * 1.4 ? 0 : clamp(jump, -260, 260);
    world.dt = dt;
    world.time += dt;
  };

  const advance = (dt: number) => {
    reading(dt);
    const { here, next, mix } = progress();
    const u = smooth(mix);
    const a: Scene = SCENES[here], b: Scene = SCENES[next];
    const blend = (key: 'glow' | 'sea' | 'pulses' | 'orbits') => a[key] + (b[key] - a[key]) * u;
    const one = aim(here), two = next === here ? one : aim(next);
    figureName = u < 0.5 ? (one.mix < 0.5 ? act(here).from : act(here).to) : act(next).from;
    const centre: Stand = { ...one.from, x: one.from.x + (two.from.x - one.from.x) * u, y: one.from.y + (two.from.y - one.from.y) * u, size: one.from.size + (two.from.size - one.from.size) * u };

    const age = world.time - born;
    const wake = smooth(age / 2.2);
    world.glow = blend('glow') * smooth(age / 0.7);
    look.sea = blend('sea') * wake;
    look.haze = smooth(age / 2.5);
    look.dust = wake;

    // The light sits in the mark's own blue dot while that is on screen, then in the figure.
    const t = world.time;
    const lampGoal = { x: centre.x + centre.size * 0.55 * Math.sin(t * 0.23 + 0.4), y: centre.y - centre.size * (0.3 + 0.25 * Math.sin(t * 0.31)) };
    if (layout.mark && here === 'hero' && u < 0.6) {
      const [x, y] = onScreen(layout.mark[0], layout.mark[1]);
      Object.assign(lampGoal, { x: x + layout.mark[2] * 0.115, y: y - layout.mark[2] * 0.135 });
    } else if (figureName === 'mark') {
      const { turn: m, x, y } = u < 0.5 ? one.from : two.from;
      const [dx, dy] = [(DOT.x - 79) / 79, -(DOT.y - 50) / 79];
      Object.assign(lampGoal, { x: x + m[0]! * dx + m[1]! * dy, y: y + m[3]! * dx + m[4]! * dy });
    }
    const swing = age < 0.1 || !dt ? 1 : 1 - Math.exp(-dt * 5);
    world.lamp.x += (lampGoal.x - world.lamp.x) * swing;
    world.lamp.y += (lampGoal.y - world.lamp.y) * swing;
    world.lamp.z = 40;
    world.lamp.power = 0.85 + 0.25 * Math.sin(t * 0.7) * Math.sin(t * 0.43);
    if (age < 0.1) network.birthplace(world.lamp.x, world.lamp.y, 0, Math.min(view.width, view.height) * 1.5);

    reachOut(centre);
    world.lean.x += (0.045 * Math.sin(t * 0.13) + tilt.x - (guest ? (hand.x / view.width) * 0.16 * hand.grip : 0) - world.lean.x) * (1 - Math.exp(-dt * 2.4));
    world.lean.y += (0.035 * Math.sin(t * 0.101 + 1) + tilt.y - (guest ? (hand.y / view.height) * 0.12 * hand.grip : 0) - world.lean.y) * (1 - Math.exp(-dt * 2.4));

    const pace = 0.5 * Math.hypot(view.width, view.height);
    for (const w of world.waves) {
      w.radius += pace * dt;
      w.power *= Math.exp(-dt * 0.95);
    }
    world.waves = world.waves.filter((w) => w.power > 0.05 && w.radius < pace * 3);
    if (t > nextRipple) {
      // From time to time a ripple leaves one of the blue dots on screen, or the heart of the figure.
      const dots = layout.dots.map(([x, y]) => onScreen(x, y)).filter(([x, y]) => Math.abs(x) < view.width / 2 && Math.abs(y) < view.height / 2);
      const from = chance() < 0.6 && dots.length ? dots[Math.floor(chance() * dots.length)]! : [world.lamp.x, world.lamp.y];
      if (t - visitor.last > 3) ripple(from[0]!, from[1]!, 0.5);
      nextRipple = t + 6 + chance() * 8;
    }

    network.step(world, one, two, u, blend('pulses') * (0.55 + 0.45 * LEVELS[level]!.nodes / 210), 0.06 + 0.94 * smooth((age - 0.12) / 1.7));
    bodies.step(world);
    return { centre, orbits: blend('orbits'), wake };
  };

  let last = 0;
  const paint = ({ centre, orbits, wake }: ReturnType<typeof advance>) => {
    const l = LEVELS[level]!;
    batch.clear();
    bodies.draw(batch, world, l.solids, 0.95 * wake);
    network.draw(batch, world, l.facets);
    if (orbits > 0.05) drawOrbits(batch, world, centre, Math.ceil(orbits), Math.min(1, orbits) * wake * 0.8);
    for (const w of world.waves) {
      const s = w.power * w.power * 0.5 * clamp(1.5 - w.radius / (view.height * 0.7));
      if (s < 0.01) continue;
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * TAU, b = ((i + 1) / 64) * TAU;
        const [ax, ay, bx, by] = [w.x + Math.cos(a) * w.radius, w.y + Math.sin(a) * w.radius, w.x + Math.cos(b) * w.radius, w.y + Math.sin(b) * w.radius];
        batch.line(ax, ay, bx, by, 1.2, 1.2, ink(1, 0.15, s * world.calm(ax, ay)), ink(1, 0.15, s * world.calm(bx, by)));
      }
    }
    renderer.draw(batch, world, look);
  };

  /* ── Keeping pace: measure the real frame time and trade detail for speed ─ */
  const meter = { frames: 0, sum: 0, started: 0, ceiling: LEVELS.length - 1, floorTested: 0, slow: 0, good: 0, display: 0 };
  let fps = 0;
  const report = (state: Status['state']) =>
    tell({ state, mode: guest ? 'interactive' : 'idle', level, fps: Math.round(fps), renderer: options.renderer, figure: figureName, ...network.report() });
  const setLevel = (next: number) => {
    level = next;
    fit();
  };
  const judge = (step: number) => {
    if (step > 400) {
      meter.frames = meter.sum = 0; // the page was asleep
      return;
    }
    meter.frames++;
    meter.sum += step;
    if (meter.sum < 1400) return;
    const mean = meter.sum / meter.frames;
    fps = 1000 / mean;
    meter.frames = meter.sum = 0;
    const wanted = Math.max(1000 / LEVELS[level]!.pace, meter.display);
    if (mean > wanted * 1.28 && world.time - born > 3) {
      meter.good = 0;
      if (++meter.slow < 2) return;
      meter.slow = 0;
      if (meter.floorTested && mean > meter.floorTested * 0.9) {
        // Less detail did not help, so the display itself runs at this pace (battery saver, for example).
        meter.display = mean;
        meter.ceiling = level + 1;
        setLevel(level + 1);
        meter.floorTested = 0;
      } else if (level > 0) {
        meter.floorTested = mean;
        meter.ceiling = level - 1;
        setLevel(level - 1);
      }
    } else {
      meter.slow = 0;
      meter.floorTested = 0;
      if (mean < wanted * 1.1 && ++meter.good > 4 && level < meter.ceiling && webgl) {
        meter.good = 0;
        setLevel(level + 1);
      }
    }
    report('running');
  };

  const later = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (run: (ms: number) => void) => setTimeout(() => run(performance.now()), 16) as unknown as number;
  const never = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  let frame = 0;
  const tick = (ms: number) => {
    frame = later(tick);
    const step = ms - last;
    // Fast displays would only cost battery: skip frames above roughly 90 a second.
    if (step < (LEVELS[level]!.pace === 30 ? 29 : 10.4)) return;
    last = ms;
    judge(step);
    paint(advance(Math.min(step, 50) / 1000));
  };

  /** Lets everything settle out of sight and draws a single picture. */
  const still = () => {
    const kept = scroll;
    scroll = seenScroll = 0;
    born = world.time - 10;
    guest = false;
    let scene = advance(1 / 30);
    for (let i = 0; i < 130; i++) scene = advance(1 / 30);
    world.dt = 0;
    paint(scene);
    scroll = seenScroll = kept;
    report('still');
  };

  const go = () => {
    if (frame || !running) return;
    last = performance.now();
    meter.frames = meter.sum = 0;
    frame = later(tick);
  };
  const halt = () => {
    never(frame);
    frame = 0;
  };

  fit();
  if (running) {
    paint(advance(1 / 60));
    go();
    report('running');
  } else still();

  return {
    layout(next: Layout) {
      layout = next;
      if (!running) still();
    },
    scroll(y: number) {
      scroll = y;
    },
    /** Screen position in pixels from the top left. */
    touch(kind: Touch, x: number, y: number) {
      const { time } = world;
      if (kind === 'leave') {
        visitor.last = -99;
        visitor.held = -1;
        return;
      }
      visitor.x = x - view.width / 2;
      visitor.y = y - view.height / 2;
      visitor.last = time;
      if (kind === 'press') {
        ripple(visitor.x, visitor.y, 1);
        visitor.held = time;
      }
      if (kind === 'release' || kind === 'lift') {
        // Phones report a lifted finger twice, as a pointer and as a touch.
        if (visitor.held >= 0 && hand.gather > 0.5) ripple(visitor.x, visitor.y, 1.5);
        visitor.held = -1;
        if (kind === 'lift') visitor.last = time - 1.9; // a finger that left the screen no longer points
      }
    },
    /** How the device is held, from -1 to 1 on each axis. */
    tilt(x: number, y: number) {
      tilt = { x: x * 0.12, y: y * 0.1 };
    },
    resize(next: View) {
      view = next;
      fit();
      if (!running) still();
    },
    /** Off: draws one still picture. */
    run(on: boolean) {
      if (on === running) return;
      running = on;
      if (on) {
        go();
        report('running');
      } else {
        halt();
        still();
      }
    },
    /** The page is hidden: stop drawing, keep the last picture. */
    pause(hidden: boolean) {
      halt();
      if (hidden) report('paused');
      else if (running) {
        go();
        report('running');
      }
    },
    report: () => report(frame ? 'running' : running ? 'paused' : 'still'),
    stop() {
      running = false;
      halt();
      renderer.destroy();
    },
  };
}
export type Engine = NonNullable<Awaited<ReturnType<typeof createEngine>>>;
