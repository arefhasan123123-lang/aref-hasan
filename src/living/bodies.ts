/**
 * Slow bodies around the network: glass solids that turn into one another, and orbits.
 *
 * The solids come from two exact families, each controlled by a single number:
 *  - the "jitterbug": octahedron → icosahedron → cuboctahedron → icosahedron → octahedron
 *  - the pyritohedron: cube → dodecahedron → rhombic dodecahedron
 */
import { ink, type Batch } from './batch.ts';
import { random, simplex } from './noise.ts';
import { clamp, smooth, type World } from './world.ts';

/* Twelve vertices in three groups: (0, ±a, ±b), (±b, 0, ±a) and (±a, ±b, 0). */
const at = (group: number, a: number, b: number) => group * 4 + (a < 0 ? 2 : 0) + (b < 0 ? 1 : 0);
const SIGNS = [1, -1];
const EIGHT = SIGNS.flatMap((s) => SIGNS.flatMap((t) => SIGNS.map((u) => [s, t, u] as const)));
const cube = (s: number, t: number, u: number) => 12 + (s < 0 ? 4 : 0) + (t < 0 ? 2 : 0) + (u < 0 ? 1 : 0);

const JITTER = {
  triangles: EIGHT.map(([s, t, u]) => [at(0, t, u), at(1, u, s), at(2, s, t)] as const),
  squares: [0, 1, 2].flatMap((g) => SIGNS.map((s) => [at(g, s, 1), at((g + 2) % 3, 1, s), at(g, s, -1), at((g + 2) % 3, -1, s)] as const)),
};
const PYRITE = {
  edges: EIGHT.flatMap(([s, t, u]) => [[cube(s, t, u), at(0, t, u)], [cube(s, t, u), at(1, u, s)], [cube(s, t, u), at(2, s, t)]] as const),
  ridges: [0, 1, 2].flatMap((g) => SIGNS.map((s) => [at(g, s, 1), at(g, s, -1)] as const)),
  faces: SIGNS.flatMap((s) => SIGNS.flatMap((t) => [
    [at(0, s, 1), cube(t, s, 1), at(2, t, s), cube(t, s, -1), at(0, s, -1)],
    [at(1, s, 1), cube(1, t, s), at(0, t, s), cube(-1, t, s), at(1, s, -1)],
    [at(2, s, 1), cube(s, 1, t), at(1, t, s), cube(s, -1, t), at(2, s, -1)],
  ])),
};

interface Solid {
  pyrite: boolean;
  home: [number, number, number];
  size: number;
  phase: number[];
  /** Pushed away from its path by the visitor, and pulled back by a spring. */
  off: Float32Array;
  speed: Float32Array;
  angle: Float32Array;
  turn: Float32Array;
}

export function createBodies(seed = 11) {
  const chance = random(seed);
  const homes: [number, number, number][] = [[-0.36, -0.24, -150], [0.4, 0.3, 90], [-0.12, 0.42, -260], [0.17, -0.46, -330], [-0.45, 0.16, 150], [0.46, -0.1, -90]];
  const solids: Solid[] = homes.map((home, i) => ({
    pyrite: i % 2 === 1,
    home,
    size: [0.062, 0.05, 0.05, 0.06, 0.03, 0.036][i]!,
    phase: Array.from({ length: 6 }, () => chance() * 6.283),
    off: new Float32Array(3),
    speed: new Float32Array(3),
    angle: Float32Array.from({ length: 3 }, () => chance() * 6.283),
    turn: Float32Array.from({ length: 3 }, () => (chance() - 0.5) * 0.24),
  }));
  let travelled = 0;
  const v = new Float32Array(60);
  const px = new Float32Array(20), py = new Float32Array(20), pz = new Float32Array(20), pl = new Float32Array(20);

  const shape = (s: Solid, time: number) => {
    const wander = Math.sin(time * 0.13 + s.phase[0]! + simplex(time * 0.03, s.phase[1]!, 0) * 1.6);
    const t = smooth(0.5 + 0.5 * wander);
    let a: number, b: number, scale: number;
    if (s.pyrite) {
      a = 1 + t;
      b = 1 - t * t;
      scale = 1 / 1.85;
      EIGHT.forEach(([p, q, r]) => {
        const k = cube(p, q, r) * 3;
        v[k] = p * scale;
        v[k + 1] = q * scale;
        v[k + 2] = r * scale;
      });
    } else {
      a = Math.cos(t * Math.PI / 2);
      b = Math.sin(t * Math.PI / 2);
      scale = 1;
    }
    for (const p of SIGNS) {
      for (const q of SIGNS) {
        const m = a * p * scale, n = b * q * scale;
        v.set([0, m, n], at(0, p, q) * 3);
        v.set([n, 0, m], at(1, p, q) * 3);
        v.set([m, n, 0], at(2, p, q) * 3);
      }
    }
    return { a: a * scale, b: b * scale, t };
  };

  return {
    step(world: World) {
      const { dt, hand, waves } = world;
      travelled += world.shift;
      for (const s of solids) {
        const grow = 1 - Math.exp(-dt * 0.9);
        for (let k = 0; k < 3; k++) {
          s.speed[k]! += (-s.off[k]! * 5 - s.speed[k]! * 2.1) * dt;
          s.off[k]! += s.speed[k]! * dt;
          const calmTurn = Math.sign(s.turn[k]!) * Math.min(Math.abs(s.turn[k]!), 0.16);
          s.turn[k]! += (calmTurn - s.turn[k]!) * grow;
          s.angle[k]! += s.turn[k]! * dt;
        }
        const where = place(s, world);
        const dx = where.u - hand.x, dy = where.v - hand.y, d = Math.hypot(dx, dy) + 0.001;
        if (hand.grip > 0.01 && d < hand.reach * 1.1) {
          const f = (1 - d / (hand.reach * 1.1)) * hand.grip;
          s.speed[0]! += (dx / d) * f * 900 * dt;
          s.speed[1]! += (dy / d) * f * 900 * dt;
          s.turn[0]! += (dy / d) * f * 3 * dt;
          s.turn[1]! -= (dx / d) * f * 3 * dt;
        }
        for (const w of waves) {
          const ex = where.u - w.x, ey = where.v - w.y, e = Math.hypot(ex, ey) + 0.001;
          const hit = Math.exp(-(((e - w.radius) / 80) ** 2)) * w.power;
          if (hit < 0.02) continue;
          s.speed[0]! += (ex / e) * hit * 2600 * dt;
          s.speed[1]! += (ey / e) * hit * 2600 * dt;
          s.turn[0]! += hit * 11 * dt;
          s.turn[1]! += hit * 9 * dt;
        }
      }
    },

    draw(batch: Batch, world: World, count: number, brightness: number) {
      for (const s of solids.slice(0, count)) {
        const { x, y, z, size } = place(s, world);
        const { a, b, t } = shape(s, world.time);
        const [ca, sa] = [Math.cos(s.angle[0]!), Math.sin(s.angle[0]!)];
        const [cb, sb] = [Math.cos(s.angle[1]!), Math.sin(s.angle[1]!)];
        const [cc, sc] = [Math.cos(s.angle[2]!), Math.sin(s.angle[2]!)];
        const total = s.pyrite ? 20 : 12;
        for (let i = 0; i < total; i++) {
          let u = v[i * 3]!, w = v[i * 3 + 1]!, d = v[i * 3 + 2]!;
          [u, d] = [u * cb + d * sb, d * cb - u * sb];
          [w, d] = [w * ca - d * sa, d * ca + w * sa];
          [u, w] = [u * cc - w * sc, w * cc + u * sc];
          const depth = z + d * size;
          const p = world.focal / (world.focal - depth);
          px[i] = (x + u * size + world.lean.x * depth) * p;
          py[i] = (y + w * size + world.lean.y * depth) * p;
          pz[i] = d;
          pl[i] = brightness * (0.34 + 0.3 * d) * world.calm(px[i]!, py[i]!);
        }
        const edge = (i: number, j: number, k: number) => {
          if (k < 0.02) return;
          batch.line(px[i]!, py[i]!, px[j]!, py[j]!, 0.9, 0.9, ink(0.25, 0.1 + pz[i]! * 0.2, pl[i]! * k), ink(0.25, 0.1 + pz[j]! * 0.2, pl[j]! * k));
        };
        const face = (i: number, j: number, k: number) => {
          const cross = (px[j]! - px[i]!) * (py[k]! - py[i]!) - (py[j]! - py[i]!) * (px[k]! - px[i]!);
          const facing = clamp(Math.abs(cross) / (size * size * 0.5));
          const shine = 0.05 + 0.26 * facing ** 4;
          batch.triangle(
            px[i]!, py[i]!, ink(0.7, 0.1, pl[i]! * shine), px[j]!, py[j]!, ink(0.8, 0, pl[j]! * shine * 0.7), px[k]!, py[k]!, ink(0.9, 0, pl[k]! * shine * 0.4),
          );
        };
        if (s.pyrite) {
          for (const [i, j] of PYRITE.edges) edge(i, j, 1);
          const ridge = smooth(t / 0.28) * clamp(b * 6); // a cube has no ridges
          for (const [i, j] of PYRITE.ridges) edge(i, j, ridge);
          for (const f of PYRITE.faces) {
            face(f[0]!, f[1]!, f[2]!);
            face(f[0]!, f[2]!, f[3]!);
            face(f[0]!, f[3]!, f[4]!);
          }
        } else {
          const side = Math.sqrt(2 - 2 * a * b);
          const firm = (length: number) => smooth((1.38 - length / side) / 0.3) * clamp(length * 3);
          for (const [i, j, k] of JITTER.triangles) {
            edge(i, j, 1);
            edge(j, k, 1);
            edge(k, i, 1);
            face(i, j, k);
          }
          for (const [i, j, k, l] of JITTER.squares) {
            edge(i, k, firm(2 * b));
            edge(j, l, firm(2 * a));
            face(i, j, k);
            face(i, k, l);
          }
        }
      }
    },
  };

  function place(s: Solid, world: World) {
    const { width, height, time } = world;
    const z = s.home[2] + s.off[2]! + 60 * Math.sin(time * 0.071 + s.phase[4]!);
    const p = world.focal / (world.focal - z);
    const tall = height * 1.5;
    // The page scrolls past them: the further away, the slower.
    const slide = s.home[1] * height - travelled * (0.12 + 0.5 * (p - 0.6));
    const wrapped = ((((slide + tall / 2) % tall) + tall) % tall) - tall / 2;
    const x = s.home[0] * width + s.off[0]! + Math.sin(time * 0.083 + s.phase[2]!) * width * 0.035 + Math.sin(time * 0.031 + s.phase[5]!) * width * 0.03;
    const y = wrapped + s.off[1]! + Math.sin(time * 0.067 + s.phase[3]!) * height * 0.04;
    const size = Math.max(22, s.size * Math.sqrt(width * height));
    return { x: x / p, y: y / p, z, size, u: x, v: y };
  }
}

/** Fine rings around a point, each with a light running along it. They tilt slowly and never repeat exactly. */
export function drawOrbits(batch: Batch, world: World, centre: { x: number; y: number; z: number; size: number }, count: number, brightness: number) {
  const STEPS = 72;
  const { time, focal, lean } = world;
  for (let k = 0; k < count; k++) {
    const radius = centre.size * (1.2 + k * 0.22 + 0.03 * Math.sin(time * 0.21 + k * 2));
    const tilt = 1.18 + 0.2 * Math.sin(time * (0.071 + k * 0.013) + k * 1.9);
    const roll = (k - 1) * 0.55 + 0.3 * Math.sin(time * (0.047 + k * 0.011) + k * 2.4);
    const [ct, st, cr, sr] = [Math.cos(tilt), Math.sin(tilt), Math.cos(roll), Math.sin(roll)];
    const head = time * (0.34 - k * 0.07) * (k % 2 ? -1 : 1) + k * 2.1 + 0.4 * simplex(time * 0.05, k * 9, 1);
    let ox = 0, oy = 0, oi = 0, ow = 0;
    for (let i = 0; i <= STEPS; i++) {
      const a = head + (i / STEPS) * Math.PI * 2;
      const cx = Math.cos(a) * radius, cy = Math.sin(a) * radius;
      const ry = cy * ct, z = centre.z + cy * st;
      const x = centre.x + cx * cr - ry * sr, y = centre.y + cx * sr + ry * cr;
      const p = focal / (focal - z);
      const u = (x + lean.x * z) * p, v = (y + lean.y * z) * p;
      const depth = clamp((p - 0.55) / 0.8);
      // Brightest just behind the light, fading over the rest of the ring.
      const run = (k % 2 ? i : STEPS - i) / STEPS;
      const trail = (1 - run) ** 5;
      const s = brightness * (0.05 + 0.13 * depth + 0.75 * trail) * world.calm(u, v);
      const c = ink(0.35 + trail * 0.6, trail * 0.35, s);
      const w = 0.6 + trail * 0.9 + depth * 0.3;
      if (i) batch.line(ox, oy, u, v, ow, w, oi, c);
      if (i === (k % 2 ? 0 : STEPS)) {
        batch.sprite(u, v, 2.4 * p, 0.25, ink(0.35, 0.95, brightness * world.calm(u, v)));
        batch.sprite(u, v, 22 * p, 1, ink(1, 0.05, brightness * 0.55 * world.calm(u, v)));
      }
      [ox, oy, oi, ow] = [u, v, c, w];
    }
  }
}
