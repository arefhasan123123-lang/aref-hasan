// The moving parts without a browser: do the network, the project animations and the quality control behave?
import { expect, test } from '@playwright/test';
import { ACTS } from '../src/acts/index.ts';
import { Paint, QUADS, sight, type Camera } from '../src/acts/paint.ts';
import { createEngine, type Status } from '../src/living/engine.ts';
import { createNetwork } from '../src/living/network.ts';
import { FIGURES, build, type FigureName } from '../src/living/shapes.ts';
import type { Aim, Stand, World } from '../src/living/world.ts';
import { onTilt } from '../src/lib/tilt.ts';

const NODES = 180;

function world(): World {
  return {
    width: 390, height: 844, focal: 900, time: 0, dt: 1 / 60, lean: { x: 0, y: 0 },
    hand: { x: 0, y: 0, vx: 0, vy: 0, grip: 0, reach: 150, gather: 0 },
    waves: [], lamp: { x: 0, y: 0, z: 40, power: 1 }, glow: 1, shift: 0, calm: () => 1,
  };
}
function stand(name: FigureName, size = 170): Stand {
  return { built: build(name, NODES), turn: Float32Array.of(size, 0, 0, 0, size, 0, 0, 0, size), size, x: 0, y: 0, z: 0 };
}
const still = (s: Stand): Aim => ({ from: s, to: s, mix: 0 });

/** A network that has settled into a globe. */
function settled(name: FigureName = 'globe', swarm = 24) {
  const w = world();
  const network = createNetwork();
  const figure = stand(name);
  network.size(NODES, swarm);
  network.birthplace(0, 0, 0, 500);
  const run = (seconds: number, aim: Aim = still(figure)) => {
    for (let i = 0; i < seconds * 60; i++) {
      w.time += w.dt;
      network.step(w, aim, aim, 0, 8);
    }
  };
  run(6);
  return { w, network, figure, run };
}
const lights = { line() {}, sprite() {}, triangle() {} } as unknown as Parameters<ReturnType<typeof createNetwork>['draw']>[0];

test('spatial hashing finds the same neighbours as comparing every pair', () => {
  for (const name of ['globe', 'pair', 'lattice'] as const) {
    const { w, network, figure } = settled(name);
    w.dt = 0; // nothing moves, so links and positions belong together
    network.step(w, still(figure), still(figure), 0, 0);
    const { x, y, z, reach, active, links } = network.positions;
    const ids = [...active()];
    const found = new Set(links().filter(([, , strength]) => strength > 1e-4).map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
    const degree = new Map<number, number>();
    for (const key of found) for (const i of key.split('-').map(Number)) degree.set(i, (degree.get(i) ?? 0) + 1);
    const near = new Map<string, number>(); // how far apart, as a share of the longest possible link
    ids.forEach((i, k) => ids.slice(k + 1).forEach((j) => {
      const r = (reach[i]! + reach[j]!) / 2;
      const d = Math.hypot(x[i]! - x[j]!, y[i]! - y[j]!, z[i]! - z[j]!) / r;
      if (d < 1) near.set(`${Math.min(i, j)}-${Math.max(i, j)}`, d);
    }));
    expect(near.size, name).toBeGreaterThan(200);
    for (const key of found) expect(near.has(key), `${name}: ${key} is linked but far apart`).toBe(true);
    // A pair without a link is only missing because one of its ends already has all the links it may have.
    for (const [key, d] of near) if (d < 0.99 && !found.has(key)) expect(Math.max(...key.split('-').map((i) => degree.get(+i) ?? 0)), `${name}: ${key}`).toBeGreaterThanOrEqual(8);
  }
});

test('the hand moves the nodes, and their springs bring them back without endless swinging', () => {
  const { w, network, run } = settled();
  network.draw(lights, w, false); // refreshes where the nodes are on screen
  const calm = network.report().stray;
  expect(calm).toBeLessThan(26);

  Object.assign(w.hand, { x: 40, y: -30, grip: 1 });
  for (let i = 0; i < 60; i++) {
    run(1 / 60);
    network.draw(lights, w, false);
  }
  const { x, y, z, active } = network.positions;
  const pushed = network.report().stray;
  expect(pushed).toBeGreaterThan(calm * 1.4);
  // Close to the pointer there is room: nodes are pushed out of its core.
  const crowd = () => [...active()].filter((i) => i < NODES && Math.hypot(x[i]! * (900 / (900 - z[i]!)) - 40, y[i]! * (900 / (900 - z[i]!)) + 30) < 32).length;
  expect(crowd()).toBeLessThanOrEqual(2);

  w.hand.grip = 0;
  const path: number[] = [];
  for (let i = 0; i < 30; i++) {
    run(0.1);
    path.push(network.report().stray);
  }
  expect(path.at(-1)!).toBeLessThan(calm * 1.35);
  expect(Math.max(...path.slice(12))).toBeLessThan(pushed * 0.6);
});

test('holding gathers the network, a tap sends a wave through it', () => {
  const { w, network, run } = settled();
  const screen = () => {
    network.draw(lights, w, false);
    const { x, y, z, active } = network.positions;
    return [...active()].filter((i) => i < NODES).map((i) => Math.hypot(x[i]! * (900 / (900 - z[i]!)), y[i]! * (900 / (900 - z[i]!))));
  };
  const within = (r: number) => screen().filter((d) => d < r).length;
  const before = within(90);
  Object.assign(w.hand, { x: 0, y: 0, grip: 1, gather: 1 });
  for (let i = 0; i < 120; i++) {
    run(1 / 60);
    network.draw(lights, w, false);
  }
  expect(within(90)).toBeGreaterThan(before * 1.5);

  Object.assign(w.hand, { grip: 0, gather: 0 });
  run(5);
  const calm = network.report().stray;
  w.waves = [{ x: 0, y: 0, radius: 4, power: 1 }];
  let most = 0;
  for (let i = 0; i < 60; i++) {
    w.waves[0]!.radius += 460 / 60;
    run(1 / 60);
    network.draw(lights, w, false);
    most = Math.max(most, network.report().stray);
  }
  expect(most).toBeGreaterThan(calm * 1.8);
  w.waves = [];
  run(4);
  expect(network.report().stray).toBeLessThan(calm * 1.4);
});

test('figures melt into each other: no node jumps, and all of them arrive', () => {
  const { w, network, figure } = settled('globe', 0);
  const { x, y, z, active } = network.positions;
  const next = stand('helix');
  let fastest = 0;
  for (let i = 0; i < 60 * 9; i++) {
    const old = [...active()].map((k) => [x[k]!, y[k]!, z[k]!] as const);
    const aim: Aim = { from: figure, to: next, mix: Math.min(1, i / (60 * 5.5)) };
    w.time += w.dt;
    network.step(w, aim, aim, 0, 8);
    [...active()].forEach((k, n) => (fastest = Math.max(fastest, Math.hypot(x[k]! - old[n]![0], y[k]! - old[n]![1], z[k]! - old[n]![2]))));
  }
  expect(fastest).toBeLessThan(12); // pixels in one frame
  expect(network.report().stray).toBeLessThan(26);
});

test('ten minutes of rough handling leave every node in place and every number finite', () => {
  const { w, network, figure } = settled();
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60 * 600; i++) {
    w.dt = chance() < 0.02 ? 0.05 : 1 / 60;
    w.time += w.dt;
    if (i % 90 === 0) Object.assign(w.hand, { x: chance() * 390 - 195, y: chance() * 844 - 422, vx: chance() * 4000 - 2000, vy: chance() * 4000 - 2000, grip: chance() < 0.5 ? 1 : 0, gather: chance() });
    if (i % 200 === 0) w.waves = [{ x: chance() * 390 - 195, y: chance() * 844 - 422, radius: 4, power: 1.5 }];
    w.waves.forEach((wave) => (wave.radius += 8));
    w.shift = chance() < 0.03 ? chance() * 520 - 260 : 0;
    network.step(w, still(figure), still(figure), 0, 9);
    if (i % 8 === 0) network.draw(lights, w, true);
  }
  const { x, y, z, active } = network.positions;
  for (const i of active()) {
    expect(Number.isFinite(x[i]! + y[i]! + z[i]!)).toBe(true);
    expect(Math.hypot(x[i]!, y[i]!, z[i]!)).toBeLessThan(2500);
  }
});

test('every figure fits any number of nodes', () => {
  for (const name of Object.keys(FIGURES) as FigureName[]) {
    for (const n of [40, 72, 131, 210, 320]) {
      const { points, reach } = build(name, n);
      expect(points.every(Number.isFinite), `${name} with ${n}`).toBe(true);
      expect(Math.max(...points.map(Math.abs)), `${name} with ${n}`).toBeLessThan(1.7);
      expect(reach, `${name} with ${n}`).toBeGreaterThan(0.05);
      expect(reach, `${name} with ${n}`).toBeLessThan(1.2);
    }
  }
});

test('project animations: five minutes of each stay inside their limits', async () => {
  for (const [name, load] of Object.entries(ACTS)) {
    const act = (await load()).default();
    for (const camera of Object.values(act.cameras)) {
      const paint = new Paint(camera);
      let most = 0;
      let dark = 0;
      for (let i = 0; i < 60 * 300; i++) {
        paint.begin({ width: 700, height: 438, cover: [1, 1], tilt: [Math.sin(i / 200) * 0.034, Math.cos(i / 260) * 0.02] });
        act.play(paint, i % 300 === 0 ? 0.05 : 1 / 60);
        if (i % 1100 === 0) act.poke?.(Math.abs(Math.sin(i)), Math.abs(Math.cos(i)), paint);
        most = Math.max(most, paint.quads);
        if (!paint.quads) dark++;
        if (i % 60 === 0) {
          const floats = paint.floats.subarray(0, paint.quads * 36);
          expect(floats.every((v, k) => k % 9 === 8 || Number.isFinite(v)), `${name} frame ${i}`).toBe(true);
        }
      }
      expect(most, name).toBeLessThan(QUADS);
      expect(dark, `${name}: frames without any light`).toBeLessThan(60 * 300 * 0.02);
      for (const list of Object.values(act.dress?.values ?? {})) expect(list.every(Number.isFinite), name).toBe(true);
    }
  }
});

test('paint and shaders agree on where things are', () => {
  const camera: Camera = { from: [-13.6, -15, 8.6], to: [0.35, 3.7, 2.55], lens: 50, size: [2000, 1250], near: 13, far: 34 };
  const paint = new Paint(camera);
  paint.begin({ width: 2000, height: 1250, cover: [1, 1], tilt: [0, 0] });
  const middle = paint.see(...camera.to);
  expect(middle.u).toBeCloseTo(0.5, 5);
  expect(middle.v).toBeCloseTo(0.5, 5);
  const point = [2.2, 4.1, 3.3] as const;
  const { u, v, near } = paint.see(...point);
  const distance = camera.far - near * (camera.far - camera.near);
  for (const axis of [0, 1, 2] as const) {
    const [start, fixed, across, down] = sight(camera, axis) as [number, number, number, number];
    expect(start + distance * (fixed + across * u + down * v)).toBeCloseTo(point[axis], 3);
  }
});

/** A display that shows every frame `cost(level)` milliseconds after the last one, and a graphics chip that says yes to everything. */
async function device(cost: (level: number) => number, level: number) {
  let now = 0;
  let next: ((ms: number) => void) | null = null;
  const kept = { raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame, now: performance.now };
  Object.assign(globalThis, { requestAnimationFrame: (run: (ms: number) => void) => ((next = run), 1), cancelAnimationFrame: () => (next = null) });
  performance.now = () => now;
  const yes: object = new Proxy(() => {}, { get: () => yes, apply: () => yes });
  const known = new Map<PropertyKey, unknown>();
  const gl = new Proxy({}, { get: (_, key) => known.get(key) ?? (known.set(key, /^[A-Z]/.test(String(key)) ? 1 : () => yes), known.get(key)) });
  const canvas = { width: 0, height: 0, getContext: () => gl, addEventListener() {} } as unknown as HTMLCanvasElement;
  const seen: Status[] = [];
  const engine = (await createEngine(canvas, {
    view: { width: 390, height: 844, ratio: 3 }, renderer: 'webgl', level, scroll: 0, running: true,
    layout: { scenes: [{ name: 'hero', top: 0 }, { name: 'about', top: 900 }], end: 1200, zones: [], fixed: [], mark: [195, 200, 360], dots: [[300, 500]], mirrored: false },
  }, (status) => seen.push(status)))!;
  return {
    engine, seen,
    run(seconds: number) {
      for (const end = now + seconds * 1000; now < end && next; ) {
        now += cost(seen.at(-1)?.level ?? level);
        const run = next;
        next = null;
        (run as (ms: number) => void)(now);
      }
      return seen.at(-1)!;
    },
    restore() {
      Object.assign(globalThis, { requestAnimationFrame: kept.raf, cancelAnimationFrame: kept.caf });
      performance.now = kept.now;
    },
  };
}

test('quality follows the device: up when it is quick, down when it struggles, unharmed by battery saving', async () => {
  const quick = await device(() => 1000 / 60, 3);
  expect(quick.run(30).level).toBe(4);
  quick.restore();

  const slow = await device((level) => [16, 17, 30, 45, 60][level]!, 3);
  const end = slow.run(40);
  expect(end.level).toBe(1);
  expect(end.fps).toBeGreaterThan(50);
  slow.restore();

  // A phone that saves its battery shows 30 frames a second however little there is to draw.
  const saving = await device(() => 1000 / 30, 3);
  expect(saving.run(40).level).toBeGreaterThanOrEqual(3);
  saving.restore();
});

test('the engine: figures change by themselves and while scrolling, it pauses, and it stops', async () => {
  const { engine, seen, run, restore } = await device(() => 1000 / 60, 3);
  run(90);
  expect(new Set(seen.map((s) => s.figure)).size).toBeGreaterThan(3);
  expect(seen.every((s) => s.mode === 'idle')).toBe(true);

  engine.touch('press', 200, 300);
  run(1.6);
  expect(seen.at(-1)!.mode).toBe('interactive');
  engine.touch('lift', 200, 300);
  run(6);
  expect(seen.at(-1)!.mode).toBe('idle');

  engine.scroll(900);
  run(3);
  expect(['helix', 'band']).toContain(seen.at(-1)!.figure);

  engine.pause(true);
  expect(seen.at(-1)!.state).toBe('paused');
  const count = seen.length;
  run(10);
  expect(seen.length).toBe(count);
  engine.pause(false);
  run(3);
  expect(seen.at(-1)!.state).toBe('running');

  engine.run(false);
  expect(seen.at(-1)!.state).toBe('still');
  engine.run(true);
  run(3);
  expect(seen.at(-1)!.state).toBe('running');
  engine.stop();
  restore();
});

test('tilt: the resting pose is the middle, and the visitor is never asked for permission', () => {
  const kept = { DeviceOrientationEvent: (globalThis as Record<string, unknown>).DeviceOrientationEvent, matchMedia: globalThis.matchMedia, addEventListener: globalThis.addEventListener };
  const listeners: ((e: { beta: number | null; gamma: number | null }) => void)[] = [];
  let asked = 0;
  Object.assign(globalThis, {
    DeviceOrientationEvent: class { static requestPermission() { asked++; } },
    screen: {}, matchMedia: () => ({ matches: true }),
    addEventListener: (_: string, run: (typeof listeners)[number]) => listeners.push(run),
  });
  const told: [number, number][] = [];
  onTilt((x, y) => told.push([x, y]), new AbortController().signal);
  listeners[0]!({ beta: null, gamma: null });
  expect(told).toEqual([]);
  listeners[0]!({ beta: 48, gamma: 3 });
  expect(told.at(-1)![0]).toBeCloseTo(0, 5);
  expect(told.at(-1)![1]).toBeCloseTo(0, 5);
  listeners[0]!({ beta: 48, gamma: 13 });
  expect(told.at(-1)![0]).toBeGreaterThan(0.4);
  listeners[0]!({ beta: 90, gamma: 60 });
  expect(Math.max(...told.flat().map(Math.abs))).toBeLessThanOrEqual(1);
  expect(asked).toBe(0);
  Object.assign(globalThis, kept);
});
