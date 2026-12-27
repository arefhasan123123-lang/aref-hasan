/**
 * The figures the network can take. Each one is a rule that places node i of n in
 * a space about two units wide; the springs then pull the live nodes towards it.
 */
import { COUNTER, DOT, OUTLINE } from '../lib/monogram.ts';

type Point = [x: number, y: number, z: number];
interface Figure {
  place: (i: number, n: number) => Point;
  /** Turns per time: a steady spin around its own upright axis, or a slow sway for figures with a front. */
  spin?: number;
  sway?: number;
  pitch?: number;
  roll?: number;
}

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const frac = (v: number) => v - Math.floor(v);
/** Two evenly spread sequences from 0 to 1 that never line up into rows. */
const even = (i: number): [number, number] => [frac(0.5 + i * 0.7548776662466927), frac(0.5 + i * 0.5698402909980532)];

function sphere(i: number, n: number, r = 1): Point {
  const y = 1 - (2 * i + 1) / n;
  const ring = Math.sqrt(1 - y * y);
  return [Math.cos(i * GOLDEN) * ring * r, y * r, Math.sin(i * GOLDEN) * ring * r];
}

/** Splits n nodes between parts of a figure and tells which part node i is in. */
function part(i: number, n: number, shares: number[]): [which: number, index: number, count: number] {
  let start = 0;
  let sum = 0;
  for (let k = 0; k < shares.length; k++) {
    sum += shares[k]!;
    const end = k === shares.length - 1 ? n : Math.round(n * sum);
    if (i < end) return [k, i - start, end - start];
    start = end;
  }
  return [0, 0, 1];
}

/** Walks along closed outlines at an even pace. */
const LOOPS = [OUTLINE, COUNTER].map((loop) => {
  const sides = loop.map(([x, y], k) => {
    const [u, v] = loop[(k + 1) % loop.length]!;
    return { x, y, u, v, length: Math.hypot(u - x, v - y) };
  });
  return { sides, length: sides.reduce((sum, s) => sum + s.length, 0) };
});
function outline(t: number): [number, number] {
  let left = t * LOOPS.reduce((sum, l) => sum + l.length, 0);
  for (const { sides } of LOOPS) {
    for (const s of sides) {
      if (left <= s.length) return [s.x + ((s.u - s.x) * left) / s.length, s.y + ((s.v - s.y) * left) / s.length];
      left -= s.length;
    }
  }
  return [0, 0];
}

export const FIGURES = {
  /** A geodesic globe. */
  globe: { place: (i, n) => sphere(i, n), spin: 0.1, pitch: 0.36 },

  torus: {
    place: (i) => {
      const [a, b] = even(i);
      const v = b * TAU - 0.4 * Math.sin(b * TAU); // evens out the inner and the outer side
      const r = 0.86 + 0.35 * Math.cos(v);
      return [Math.cos(a * TAU) * r, Math.sin(v) * 0.35, Math.sin(a * TAU) * r];
    },
    spin: 0.12, pitch: 0.95, roll: 0.3,
  },

  /** A Möbius band: follow it once around and you arrive on the other side. */
  band: {
    place: (i, n) => {
      const threads = n < 150 ? 4 : 5;
      const u = ((Math.floor(i / threads) + (i % 2) * 0.5) / Math.ceil(n / threads)) * TAU;
      const v = ((i % threads) / (threads - 1) - 0.5) * 0.86;
      const r = 0.98 + v * Math.cos(u / 2);
      return [Math.cos(u) * r, v * Math.sin(u / 2) * 1.15, Math.sin(u) * r];
    },
    spin: 0.14, pitch: 0.72, roll: 0.24,
  },

  /** Two double strands and the rungs between them. */
  helix: {
    place: (i, n) => {
      const [which, k, count] = part(i, n, [0.36, 0.36, 0.28]);
      const steps = which === 2 ? Math.ceil(count / 4) : Math.ceil(count / 2);
      const y = ((which === 2 ? Math.floor(k / 4) : Math.floor(k / 2)) + 0.5) / steps * 2.9 - 1.45;
      const a = y * 3.1 + (which === 1 ? Math.PI : 0);
      const r = which === 2 ? ((k % 4) - 1.5) * 0.17 : k % 2 ? 0.6 : 0.44;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    },
    spin: 0.3, pitch: 0.12, roll: 1.02,
  },

  /** A cubic grid; nodes left over circle it. */
  lattice: {
    place: (i, n) => {
      const k = Math.max(2, Math.floor(Math.cbrt(n + 0.5)));
      if (i >= k ** 3) return sphere(i - k ** 3, Math.max(1, n - k ** 3), 1.2);
      const at = (v: number) => ((v % k) / (k - 1)) * 1.36 - 0.68;
      return [at(i), at(Math.floor(i / k)), at(Math.floor(i / k / k))];
    },
    spin: 0.12, pitch: 0.5, roll: 0.16,
  },

  /** Two networks that reach each other through one point in the middle. */
  pair: {
    place: (i, n) => {
      const [which, k, count] = part(i, n, [0.42, 0.42, 0.16]);
      if (which === 2) {
        const t = (k + 0.5) / count;
        return [t * 1.5 - 0.75, Math.sin(t * Math.PI) * -0.16, Math.sin(t * TAU) * 0.08];
      }
      const [x, y, z] = sphere(k, count, 0.52);
      return [x + (which ? 1.05 : -1.05), y, z];
    },
    sway: 0.5, pitch: 0.22,
  },

  /** A ring network with a hub. */
  ring: {
    place: (i, n) => {
      const [which, k, count] = part(i, n, [0.66, 0.2, 0.14]);
      const a = ((k + 0.5) / count) * TAU;
      if (which === 0) {
        const wide = 1 + ((k % 3) - 1) * 0.085;
        return [Math.cos(a) * wide, ((k % 2) - 0.5) * 0.1, Math.sin(a) * wide];
      }
      if (which === 2) return sphere(k, count, 0.2);
      const r = 0.36 + (k % 4) * 0.15;
      const spoke = Math.floor((k / count) * 7) * (TAU / 7);
      return [Math.cos(spoke) * r, 0, Math.sin(spoke) * r];
    },
    spin: 0.15, pitch: 0.72, roll: -0.12,
  },

  /** Two arrays facing each other; everything between them passes through one narrow channel. */
  link: {
    place: (i, n) => {
      const around = n < 150 ? 9 : 12;
      const rings = Math.ceil(n / around);
      const ring = Math.floor(i / around);
      const v = (ring / (rings - 1)) * 2 - 1;
      const a = ((i % around) + (ring % 2) * 0.5) * (TAU / around) + v * 0.9;
      const r = Math.sqrt(0.035 + 0.42 * v * v);
      return [v * 1.32, Math.cos(a) * r, Math.sin(a) * r];
    },
    sway: 0.5, pitch: 0.24, roll: 0.14,
  },

  /** Sheets one behind the other: a picture taken apart by depth. */
  layers: {
    place: (i, n) => {
      const [which, k, count] = part(i, n, [0.2, 0.2, 0.2, 0.2, 0.2]);
      const across = Math.max(2, Math.round(Math.sqrt(count * 1.5)));
      const down = Math.ceil(count / across);
      const x = ((k % across) / (across - 1)) * 1.7 - 0.85;
      const y = down > 1 ? (Math.floor(k / across) / (down - 1)) * 1.04 - 0.52 : 0;
      return [x, y, which * 0.5 - 1];
    },
    sway: 0.42, pitch: 0.2,
  },

  /** A flat lot, seen from above, with the way out standing up from it. */
  lot: {
    place: (i, n) => {
      const across = Math.max(4, Math.round(Math.sqrt(n * 1.5)));
      const down = Math.ceil(n / across);
      const x = (((i % across) + (Math.floor(i / across) % 2) * 0.5) / (across - 0.5)) * 2.3 - 1.15;
      const z = (Math.floor(i / across) / (down - 1)) * 1.6 - 0.8;
      const route = Math.sin(z * 2.9 + 0.5) * 0.62;
      return [x, -0.55 * Math.exp(-((x - route) ** 2) / 0.05), z];
    },
    sway: 0.55, pitch: 0.7,
  },

  /** The AH monogram, with its dot. */
  mark: {
    place: (i, n) => {
      const [which, k, count] = part(i, n, [0.88, 0.12]);
      if (which === 1) {
        const [x, y, z] = sphere(k, count, DOT.r / 79);
        return [x + (DOT.x - 79) / 79, y - (DOT.y - 50) / 79, z];
      }
      const [x, y] = outline((Math.floor(k / 2) + 0.5) / Math.ceil(count / 2));
      return [(x - 79) / 79, -(y - 50) / 79, k % 2 ? 0.15 : -0.15];
    },
    sway: 0.42, pitch: 0.06,
  },
} satisfies Record<string, Figure>;

export type FigureName = keyof typeof FIGURES;
export const figure = (name: FigureName): Figure => FIGURES[name];

export interface Built {
  points: Float32Array;
  /** How far a node of this figure looks for neighbours, in the figure's own units. */
  reach: number;
}

/** Places all n nodes and measures how far apart neighbours are. */
export function build(name: FigureName, n: number): Built {
  const { place } = figure(name);
  const points = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) points.set(place(i, n), i * 3);
  let sum = 0;
  const near = new Float32Array(4);
  for (let i = 0; i < n; i++) {
    near.fill(Infinity);
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      let d = Math.hypot(points[i * 3]! - points[j * 3]!, points[i * 3 + 1]! - points[j * 3 + 1]!, points[i * 3 + 2]! - points[j * 3 + 2]!);
      for (let k = 0; k < 4; k++) {
        if (d < near[k]!) [near[k], d] = [d, near[k]!];
      }
    }
    sum += Math.min(near[3]!, 1);
  }
  return { points, reach: (sum / n) * 1.38 };
}
