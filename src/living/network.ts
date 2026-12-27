/**
 * The live network. Every node hangs on a damped spring between where it is and
 * where the current figure wants it; links appear between neighbours and fade with
 * distance; light travels along the links; a free swarm circles the figure.
 */
import { ink, type Batch } from './batch.ts';
import { curl, random } from './noise.ts';
import { clamp, smooth, type Aim, type Stand, type World } from './world.ts';

const STRUCTURE = 320;
const SWARM = 96;
const MAX = STRUCTURE + SWARM;
const LINKS = 2600;
const DEGREE = 8;
const BUCKETS = 4096;
const PULSES = 72;

const STIFFNESS = 17;
const DAMPING = 4.1;

interface Pulse {
  from: number;
  to: number;
  before: number;
  at: number;
  speed: number;
  hops: number;
  bright: number;
}

const pair = (i: number, j: number) => (i < j ? i * MAX + j : j * MAX + i);
const bucket = (a: number, b: number, c: number) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & (BUCKETS - 1);

export function createNetwork(seed = 5) {
  const chance = random(seed);
  const floats = () => new Float32Array(MAX);
  const x = floats(), y = floats(), z = floats();
  const vx = floats(), vy = floats(), vz = floats();
  const fx = floats(), fy = floats(), fz = floats();
  const tx = floats(), ty = floats(), tz = floats();
  /** Position on screen and perspective scale, refreshed once per frame. */
  const sx = floats(), sy = floats(), sp = floats();
  const reach = floats(), loose = floats(), shown = floats(), flash = floats();
  const light = floats(), blue = floats(), white = floats();
  const own = floats().map(() => chance());
  const lag = floats().map(() => chance());

  let structure = 0;
  let swarm = 0;
  let count = 0;
  const active = new Int16Array(MAX);
  const birth = { x: 0, y: 0, z: 0, force: 0 };

  /* Spatial hash: space is cut into cubes as wide as the longest link, so a node only looks at the cubes around it. */
  const head = new Int16Array(BUCKETS);
  const after = new Int16Array(MAX);
  const cx = new Int16Array(MAX), cy = new Int16Array(MAX), cz = new Int16Array(MAX);

  /* Links are kept between frames, so each one can fade in and out instead of blinking. */
  const la = new Int16Array(LINKS), lb = new Int16Array(LINKS);
  const strength = new Float32Array(LINKS), goal = new Float32Array(LINKS);
  const live = new Int16Array(LINKS);
  const spare = Int16Array.from({ length: LINKS }, (_, i) => LINKS - 1 - i);
  let links = 0;
  const known = new Map<number, number>();
  const ties = new Int16Array(MAX * DEGREE);
  const degree = new Uint8Array(MAX);
  const crowd = new Uint8Array(MAX);
  /** How many others press against a node. */
  const packed = new Uint16Array(MAX);

  /* What each member of the swarm sees of its neighbours. */
  const seen = new Uint8Array(MAX);
  const mvx = floats(), mvy = floats(), mvz = floats();
  const mx = floats(), my = floats(), mz = floats();

  let pulses: Pulse[] = [];
  let owed = 0;
  const flow = new Float32Array(3);

  let ox = 0, oy = 0, oz = 0;
  const stand = (s: Stand, i: number) => {
    const p = s.built.points, m = s.turn;
    const a = p[i * 3]!, b = p[i * 3 + 1]!, c = p[i * 3 + 2]!;
    ox = m[0]! * a + m[1]! * b + m[2]! * c + s.x;
    oy = m[3]! * a + m[4]! * b + m[5]! * c + s.y;
    oz = m[6]! * a + m[7]! * b + m[8]! * c + s.z;
  };
  /** Nodes leave one figure for the next at slightly different moments. */
  const turnTo = (mix: number, i: number) => smooth(mix * 1.75 - lag[i]! * 0.75);
  let far = 0, stir = 0;
  const aimAt = ({ from, to, mix }: Aim, i: number) => {
    stand(from, i);
    far = from.built.reach * from.size;
    stir = 0;
    if (mix <= 0) return;
    const w = turnTo(mix, i);
    const px = ox, py = oy, pz = oz;
    stand(to, i);
    ox = px + (ox - px) * w;
    oy = py + (oy - py) * w;
    oz = pz + (oz - pz) * w;
    far += (to.built.reach * to.size - far) * w;
    stir = 4 * w * (1 - w);
  };

  const appear = (i: number) => {
    const a = chance() * 6.283, b = chance() * 2 - 1, ring = Math.sqrt(1 - b * b);
    const force = birth.force * (0.35 + 0.65 * chance());
    x[i] = birth.x;
    y[i] = birth.y;
    z[i] = birth.z;
    vx[i] = Math.cos(a) * ring * force;
    vy[i] = Math.sin(a) * ring * force;
    vz[i] = b * force * 0.7;
    sp[i] = 1;
    flash[i] = birth.force ? 0.8 : 0;
  };

  /** Called once for every pair of nodes close enough to matter. */
  const meet = (i: number, j: number, stamp: Float32Array) => {
    const dx = x[j]! - x[i]!, dy = y[j]! - y[i]!, dz = z[j]! - z[i]!;
    const r = (reach[i]! + reach[j]!) / 2;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r) return;
    const d = Math.sqrt(d2) + 0.001;
    const close = 1 - d / r;

    // Neighbours that come too near push each other away, as in a force-directed graph.
    const press = close > 0.55 ? (close - 0.55) * 520 : 0;
    if (press) {
      const k = press / d;
      fx[i]! -= dx * k;
      fy[i]! -= dy * k;
      fz[i]! -= dz * k;
      fx[j]! += dx * k;
      fy[j]! += dy * k;
      fz[j]! += dz * k;
      packed[i]!++;
      packed[j]!++;
    }
    if (i >= STRUCTURE && j >= STRUCTURE) {
      see(i, j);
      see(j, i);
    }

    const key = pair(i, j);
    let l = known.get(key);
    if (l === undefined) {
      if (links === LINKS || crowd[i]! >= DEGREE || crowd[j]! >= DEGREE) return;
      l = spare[LINKS - 1 - links]!;
      live[links++] = l;
      known.set(key, l);
      la[l] = i;
      lb[l] = j;
      strength[l] = 0;
    }
    crowd[i]!++;
    crowd[j]!++;
    stamp[l] = smooth(close * 2.4) * Math.min(shown[i]!, shown[j]!);
  };
  const see = (i: number, j: number) => {
    seen[i]!++;
    mvx[i]! += vx[j]!;
    mvy[i]! += vy[j]!;
    mvz[i]! += vz[j]!;
    mx[i]! += x[j]!;
    my[i]! += y[j]!;
    mz[i]! += z[j]!;
  };

  const connect = (dt: number) => {
    let cell = 60;
    for (let q = 0; q < count; q++) {
      const i = active[q]!;
      if (reach[i]! > cell) cell = reach[i]!;
      fx[i] = fy[i] = fz[i] = 0;
      crowd[i] = degree[i] = seen[i] = packed[i] = 0;
      mvx[i] = mvy[i] = mvz[i] = mx[i] = my[i] = mz[i] = 0;
    }
    goal.fill(0);
    head.fill(-1);
    for (let q = 0; q < count; q++) {
      const i = active[q]!;
      const a = (cx[i] = Math.floor(x[i]! / cell));
      const b = (cy[i] = Math.floor(y[i]! / cell));
      const c = (cz[i] = Math.floor(z[i]! / cell));
      for (let u = a - 1; u <= a + 1; u++) {
        for (let v = b - 1; v <= b + 1; v++) {
          for (let w = c - 1; w <= c + 1; w++) {
            for (let j = head[bucket(u, v, w)]!; j >= 0; j = after[j]!) {
              if (cx[j] === u && cy[j] === v && cz[j] === w) meet(i, j, goal);
            }
          }
        }
      }
      const slot = bucket(a, b, c);
      after[i] = head[slot]!;
      head[slot] = i;
    }

    const rise = 1 - Math.exp(-dt * 5);
    for (let k = links - 1; k >= 0; k--) {
      const l = live[k]!;
      strength[l]! += (goal[l]! - strength[l]!) * rise;
      const i = la[l]!, j = lb[l]!;
      if (goal[l] === 0 && strength[l]! < 0.01) {
        known.delete(pair(i, j));
        live[k] = live[--links]!;
        spare[LINKS - 1 - links] = l;
        continue;
      }
      if (degree[i]! < DEGREE) ties[i * DEGREE + degree[i]!++] = l;
      if (degree[j]! < DEGREE) ties[j * DEGREE + degree[j]!++] = l;
    }
  };

  const push = (world: World, stiffness: number) => {
    const { dt, hand, waves, time, shift, width, height } = world;
    const hold = Math.exp(-dt * DAMPING), glide = Math.exp(-dt * 0.55), fade = Math.exp(-dt * 2.7);
    for (let q = 0; q < count; q++) {
      const i = active[q]!;
      const p = sp[i]!;
      const free = i >= STRUCTURE;
      let ax = fx[i]!, ay = fy[i]!, az = fz[i]!;

      curl(x[i]! * 0.0021, y[i]! * 0.0021, z[i]! * 0.0021 + time * 0.05, flow);
      const drift = free ? 46 : 92 + loose[i]! * 620;
      ax += flow[0]! * drift;
      ay += flow[1]! * drift;
      az += flow[2]! * drift;

      if (!free && i < structure) {
        const k = stiffness * (0.78 + 0.44 * own[i]!);
        ax += (tx[i]! - x[i]!) * k;
        ay += (ty[i]! - y[i]!) * k;
        az += (tz[i]! - z[i]!) * k;
      } else if (free) {
        // The swarm: keep apart, fly the same way, stay together, circle the figure.
        const n = seen[i]!;
        if (n) {
          ax += (mvx[i]! / n - vx[i]!) * 1.1 + (mx[i]! / n - x[i]!) * 0.32;
          ay += (mvy[i]! / n - vy[i]!) * 1.1 + (my[i]! / n - y[i]!) * 0.32;
          az += (mvz[i]! / n - vz[i]!) * 1.1 + (mz[i]! / n - z[i]!) * 0.32;
        }
        const hx = tx[i]! - x[i]!, hy = ty[i]! - y[i]!, hz = tz[i]! - z[i]!;
        const h = Math.hypot(hx, hy, hz) + 1;
        const pull = clamp((h - loose[i]!) * 0.22, -46, 60) / h;
        ax += hx * pull + (hz / h) * 24;
        ay += hy * pull;
        az += hz * pull - (hx / h) * 24;
        const wide = (width * 0.54) / p, tall = (height * 0.54) / p;
        if (x[i]! > wide) ax -= (x[i]! - wide) * 4;
        else if (x[i]! < -wide) ax -= (x[i]! + wide) * 4;
        if (y[i]! > tall) ay -= (y[i]! - tall) * 4;
        else if (y[i]! < -tall) ay -= (y[i]! + tall) * 4;
        if (z[i]! > 230) az -= (z[i]! - 230) * 4;
        const quiet = world.calm(sx[i]!, sy[i]!);
        if (quiet < 0.9) {
          ax += (world.calm(sx[i]! + 30, sy[i]!) - world.calm(sx[i]! - 30, sy[i]!)) * 330;
          ay += (world.calm(sx[i]!, sy[i]! + 30) - world.calm(sx[i]!, sy[i]! - 30)) * 330;
        }
      }

      if (hand.grip > 0.01) {
        const dx = sx[i]! - hand.x, dy = sy[i]! - hand.y;
        const d = Math.hypot(dx, dy) + 0.001;
        const reachable = hand.reach * (1 + 0.7 * hand.gather);
        if (d < reachable) {
          // Near the pointer nodes are pushed away; a little further out they are drawn in, with a slight swirl.
          const t = d / reachable;
          const core = 0.4 - 0.3 * hand.gather;
          const force = t < core ? (1 - t / core) * 3100 : -Math.sin(((t - core) / (1 - core)) * Math.PI) * (1500 + 2600 * hand.gather);
          const g = (hand.grip * (free ? 0.45 : 1)) / d;
          const swirl = (1 - t) * (520 + 1500 * hand.gather) * g;
          ax += dx * force * g - dy * swirl;
          ay += dy * force * g + dx * swirl;
          az += (1 - t) * (1 - t) * 1500 * hand.grip;
          ax += hand.vx * (1 - t) * 1.1 * hand.grip;
          ay += hand.vy * (1 - t) * 1.1 * hand.grip;
        }
      }
      for (let w = 0; w < waves.length; w++) {
        const wave = waves[w]!;
        const dx = sx[i]! - wave.x, dy = sy[i]! - wave.y;
        const d = Math.hypot(dx, dy) + 0.001;
        const off = (d - wave.radius) / 74;
        if (off > 2.4 || off < -2.4) continue;
        const e = Math.exp(-off * off) * wave.power;
        ax += (dx / d) * e * 5400;
        ay += (dy / d) * e * 5400;
        az += e * 3900;
        if (e > flash[i]!) flash[i] = Math.min(1, e);
        if (e > 0.45 && chance() < dt * 2.4) send(i);
      }

      // Scrolling drags the nodes along; near ones follow further, then the springs bring them back.
      y[i]! -= shift * (free ? 0.42 : 0.16) * p;

      const keep = free ? glide : hold;
      vx[i] = (vx[i]! + ax * dt) * keep;
      vy[i] = (vy[i]! + ay * dt) * keep;
      vz[i] = (vz[i]! + az * dt) * keep;
      if (free) {
        const v = Math.hypot(vx[i]!, vy[i]!, vz[i]!) + 0.001;
        const fit = v > 105 ? 1 - Math.min(1, dt * 3) * (1 - 105 / v) : v < 17 ? 17 / v : 1;
        vx[i]! *= fit;
        vy[i]! *= fit;
        vz[i]! *= fit;
      }
      x[i]! += vx[i]! * dt;
      y[i]! += vy[i]! * dt;
      z[i]! += vz[i]! * dt;
      const front = world.focal * 0.62; // never past the eye
      if (z[i]! > front) z[i] = front;
      flash[i]! *= fade;
    }
  };

  const otherEnd = (l: number, i: number) => (la[l] === i ? lb[l]! : la[l]!);

  /** Starts a pulse of light at node i. */
  const send = (i: number, bright = 0.6 + chance() * 0.4) => {
    const n = degree[i]!;
    if (!n || pulses.length >= PULSES) return;
    const l = ties[i * DEGREE + Math.floor(chance() * n)]!;
    pulses.push({ from: i, to: otherEnd(l, i), before: -1, at: 0, speed: 190 + chance() * 260, hops: 3 + Math.floor(chance() * 8), bright });
    flash[i] = Math.max(flash[i]!, 0.7 * bright);
  };

  const travel = (world: World, rate: number) => {
    const { dt, lamp, hand } = world;
    owed += rate * dt;
    while (owed > 1) {
      owed--;
      // Half the pulses start at the blue light or at the visitor's hand, the rest anywhere.
      const near = chance() < 0.55;
      const goX = hand.grip > 0.4 ? hand.x : lamp.x, goY = hand.grip > 0.4 ? hand.y : lamp.y;
      let best = active[Math.floor(chance() * count)]!;
      for (let k = 0; near && k < 14; k++) {
        const i = active[Math.floor(chance() * count)]!;
        if (Math.hypot(sx[i]! - goX, sy[i]! - goY) < Math.hypot(sx[best]! - goX, sy[best]! - goY)) best = i;
      }
      if (count) send(best);
    }
    const kept: Pulse[] = [];
    for (const s of pulses) {
      const length = Math.hypot(x[s.to]! - x[s.from]!, y[s.to]! - y[s.from]!, z[s.to]! - z[s.from]!) + 1;
      s.at += (s.speed * dt) / length;
      if (!known.has(pair(s.from, s.to))) s.hops = 0;
      if (s.at < 1 && s.hops > 0) {
        kept.push(s);
        continue;
      }
      if (s.hops <= 0) continue;
      flash[s.to] = Math.max(flash[s.to]!, 0.75 * s.bright);
      // Carry on in roughly the same direction, with some freedom.
      const dx = x[s.to]! - x[s.from]!, dy = y[s.to]! - y[s.from]!, dz = z[s.to]! - z[s.from]!;
      let next = -1;
      let best = -0.35;
      for (let k = 0; k < degree[s.to]!; k++) {
        const o = otherEnd(ties[s.to * DEGREE + k]!, s.to);
        if (o === s.from) continue;
        const ex = x[o]! - x[s.to]!, ey = y[o]! - y[s.to]!, ez = z[o]! - z[s.to]!;
        const straight = (dx * ex + dy * ey + dz * ez) / (length * (Math.hypot(ex, ey, ez) + 1));
        const score = straight * 0.8 + chance() * 0.9;
        if (score > best) [best, next] = [score, o];
      }
      if (next < 0) continue;
      kept.push({ ...s, before: s.from, from: s.to, to: next, at: Math.min(0.9, s.at - 1), hops: s.hops - 1 });
    }
    pulses = kept;
  };

  return {
    /** How many nodes hold the figure and how many fly free. */
    size(nodes: number, free: number) {
      structure = Math.min(nodes, STRUCTURE);
      swarm = Math.min(free, SWARM);
    },
    /** New nodes burst out of this point. */
    birthplace(px: number, py: number, pz: number, force: number) {
      Object.assign(birth, { x: px, y: py, z: pz, force });
    },
    pulse: () => count && send(active[Math.floor(chance() * count)]!),

    step(world: World, here: Aim, next: Aim, mix: number, rate: number, eagerness = 1) {
      const { dt } = world;
      count = 0;
      const grow = 1 - Math.exp(-dt * 2.6);
      for (let i = 0; i < MAX; i++) {
        const want = i < STRUCTURE ? i < structure : i - STRUCTURE < swarm;
        if (want && shown[i] === 0) appear(i);
        shown[i]! += ((want ? 1 : 0) - shown[i]!) * grow;
        if (!want && shown[i]! < 0.01) {
          shown[i] = 0;
          continue;
        }
        active[count++] = i;
      }
      for (let q = 0; q < count; q++) {
        const i = active[q]!;
        if (i < structure) {
          aimAt(here, i);
          let r = far, s = stir;
          if (mix > 0) {
            const w = turnTo(mix, i);
            const px = ox, py = oy, pz = oz;
            aimAt(next, i);
            ox = px + (ox - px) * w;
            oy = py + (oy - py) * w;
            oz = pz + (oz - pz) * w;
            r += (far - r) * w;
            s = Math.max(s, stir, 4 * w * (1 - w));
          }
          tx[i] = ox;
          ty[i] = oy;
          tz[i] = oz;
          reach[i] = r;
          loose[i] = s;
        } else if (i >= STRUCTURE) {
          const from = here.from, to = next.from;
          tx[i] = from.x + (to.x - from.x) * mix;
          ty[i] = from.y + (to.y - from.y) * mix;
          tz[i] = from.z + (to.z - from.z) * mix;
          const size = from.size + (to.size - from.size) * mix;
          loose[i] = size * (1.05 + 0.75 * own[i]!); // each one's own orbit
          reach[i] = clamp(size * 0.42, 70, 170);
        }
      }
      connect(dt);
      push(world, STIFFNESS * eagerness);
      travel(world, rate);
    },

    draw(batch: Batch, world: World, facets: boolean) {
      const { focal, lean, lamp, hand, glow, time } = world;
      const wide = world.width / 2 + 60, tall = world.height / 2 + 60;
      const lampR = 1 / (260 * 260);
      for (let q = 0; q < count; q++) {
        const i = active[q]!;
        const p = focal / (focal - z[i]!);
        const u = (x[i]! + lean.x * z[i]!) * p, v = (y[i]! + lean.y * z[i]!) * p;
        sx[i] = u;
        sy[i] = v;
        sp[i] = p;
        const depth = clamp((p - 0.62) / 0.68);
        const dx = x[i]! - lamp.x, dy = y[i]! - lamp.y, dz = z[i]! - lamp.z;
        const lit = lamp.power / (1 + (dx * dx + dy * dy + dz * dz) * lampR);
        let touch = 0;
        if (hand.grip > 0.01) {
          const d = Math.hypot(u - hand.x, v - hand.y) / hand.reach;
          if (d < 1) touch = (1 - d) * (1 - d) * hand.grip;
        }
        const f = flash[i]!;
        // Behind text a node is dim, and all the dimmer the more of them share the place: their light adds up.
        let calm = world.calm(u, v);
        calm *= calm + (1 - calm) * Math.min(1, 4 / (1 + packed[i]!));
        light[i] = shown[i]! * glow * (0.13 + 0.62 * depth + 0.4 * lit + 0.7 * touch + 0.8 * f) * calm;
        blue[i] = 0.12 + lit * 0.85 + f * 0.75 + touch * 0.6;
        white[i] = f * f * 0.45 + depth * 0.16;
      }

      if (facets) {
        // Three neighbours that all know each other form a pane of glass; it glints when it faces the light.
        const a1 = time * 0.23, a2 = time * 0.17 + 1;
        const nx = Math.sin(a1) * 0.8, ny = Math.sin(a2) * 0.55, nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
        for (let q = 0; q < count; q++) {
          const i = active[q]!;
          for (let m = 0; m < degree[i]!; m++) {
            const lm = ties[i * DEGREE + m]!;
            const j = otherEnd(lm, i);
            if (j < i || strength[lm]! < 0.2) continue;
            for (let n = m + 1; n < degree[i]!; n++) {
              const ln = ties[i * DEGREE + n]!;
              const k = otherEnd(ln, i);
              if (k < i || strength[ln]! < 0.2) continue;
              const third = known.get(pair(j, k));
              if (third === undefined) continue;
              const firm = strength[lm]! * strength[ln]! * strength[third]!;
              if (firm < 0.05) continue;
              const ax = x[j]! - x[i]!, ay = y[j]! - y[i]!, az = z[j]! - z[i]!;
              const bx = x[k]! - x[i]!, by = y[k]! - y[i]!, bz = z[k]! - z[i]!;
              const ux = ay * bz - az * by, uy = az * bx - ax * bz, uz = ax * by - ay * bx;
              const face = Math.abs(ux * nx + uy * ny + uz * nz) / (Math.hypot(ux, uy, uz) + 0.001);
              const shine = face * face * face;
              const s = firm * (0.022 + 0.17 * shine * shine * shine);
              batch.triangle(
                sx[i]!, sy[i]!, ink(blue[i]! + 0.35, shine * 0.25, light[i]! * s),
                sx[j]!, sy[j]!, ink(blue[j]! + 0.35, shine * 0.25, light[j]! * s),
                sx[k]!, sy[k]!, ink(blue[k]! + 0.35, shine * 0.25, light[k]! * s),
              );
            }
          }
        }
      }

      for (let k = 0; k < links; k++) {
        const l = live[k]!;
        const i = la[l]!, j = lb[l]!;
        const s = strength[l]! * 0.62;
        const a = light[i]! * s, b = light[j]! * s;
        if (a + b < 0.012) continue;
        const ax = sx[i]!, ay = sy[i]!, bx = sx[j]!, by = sy[j]!;
        if ((ax > wide && bx > wide) || (ax < -wide && bx < -wide) || (ay > tall && by > tall) || (ay < -tall && by < -tall)) continue;
        batch.line(ax, ay, bx, by, clamp(0.85 * sp[i]!, 0.6, 1.7), clamp(0.85 * sp[j]!, 0.6, 1.7), ink(blue[i]!, white[i]!, a), ink(blue[j]!, white[j]!, b));
      }

      // The visitor's hand is a node too.
      if (hand.grip > 0.02) {
        for (let q = 0; q < count; q++) {
          const i = active[q]!;
          const d = Math.hypot(sx[i]! - hand.x, sy[i]! - hand.y) / (hand.reach * 0.86);
          if (d > 1 || sp[i]! < 0.8) continue;
          const s = (1 - d) * (1 - d) * hand.grip * 0.75;
          batch.line(hand.x, hand.y, sx[i]!, sy[i]!, 0.7, 1.1, ink(0.9, 0.25, s * 0.7), ink(0.8, 0.1, s));
        }
        batch.sprite(hand.x, hand.y, hand.reach * 0.5, 1, ink(1, 0, 0.13 * hand.grip));
      }

      for (let q = 0; q < count; q++) {
        const i = active[q]!;
        const u = sx[i]!, v = sy[i]!;
        if (u > wide || u < -wide || v > tall || v < -tall || light[i]! < 0.008) continue;
        const p = sp[i]!, f = flash[i]!;
        const free = i >= STRUCTURE;
        // Out of focus towards the reader: larger, softer, fainter.
        const blur = clamp((p - 1.2) * 2.6);
        const r = (free ? 1.1 : 1.25 + own[i]! * 1.15) * p * (1 + f * 0.7) * (1 + blur * 2.2);
        batch.sprite(u, v, r, 0.15 + blur * 0.75, ink(blue[i]!, white[i]! + 0.25, (light[i]! * 1.25) / (1 + blur * 3)));
        const halo = f * 0.5 + blue[i]! * 0.16;
        if (halo > 0.07) batch.sprite(u, v, r * 6.5, 1, ink(1, f * 0.3, light[i]! * halo * 0.55));
        if (free) {
          const k = 0.16 * p;
          batch.line(u - vx[i]! * k, v - vy[i]! * k, u, v, 0.3, 1.1, 0, ink(0.7, 0.3, light[i]! * 0.7));
        }
      }

      for (const s of pulses) {
        const i = s.from, j = s.to, h = s.before;
        const dx = sx[j]! - sx[i]!, dy = sy[j]! - sy[i]!;
        const length = Math.hypot(dx, dy) + 0.001;
        const px = sx[i]! + dx * s.at, py = sy[i]! + dy * s.at;
        const tail = 58 * sp[i]!;
        const a = s.bright * glow * clamp(0.25 + light[i]! + light[j]!) * Math.min(1, s.hops * 0.5 + 1 - s.at) * world.calm(px, py);
        const run = s.at * length;
        const w = 1.9 * sp[i]!;
        if (run < tail && h >= 0) {
          const ex = sx[i]! - sx[h]!, ey = sy[i]! - sy[h]!;
          const back = Math.min(1, (tail - run) / (Math.hypot(ex, ey) + 0.001));
          const joint = 1 - run / tail;
          batch.line(sx[i]! - ex * back, sy[i]! - ey * back, sx[i]!, sy[i]!, 0.4, w * joint, 0, ink(1, 0.2 * joint, a * joint));
          batch.line(sx[i]!, sy[i]!, px, py, w * joint, w, ink(1, 0.2 * joint, a * joint), ink(1, 0.5, a));
        } else {
          const back = Math.min(1, tail / length) * Math.min(1, run / tail);
          batch.line(px - dx * back, py - dy * back, px, py, 0.4, w, 0, ink(1, 0.5, a));
        }
        batch.sprite(px, py, 2.1 * sp[i]!, 0.3, ink(0.6, 0.9, a));
        batch.sprite(px, py, 17 * sp[i]!, 1, ink(1, 0.05, a * 0.5));
      }
    },

    /** Numbers for the tests: how many of everything, and how far nodes are from where they belong. */
    report() {
      let stray = 0;
      let n = 0;
      for (let q = 0; q < count; q++) {
        const i = active[q]!;
        if (i >= structure) continue;
        stray += Math.hypot(tx[i]! - x[i]!, ty[i]! - y[i]!, tz[i]! - z[i]!);
        n++;
      }
      return { nodes: count, links, pulses: pulses.length, stray: n ? stray / n : 0 };
    },
    positions: { x, y, z, active: () => active.subarray(0, count), reach, links: () => Array.from(live.subarray(0, links), (l) => [la[l]!, lb[l]!, goal[l]!] as const) },
  };
}

export type Network = ReturnType<typeof createNetwork>;
