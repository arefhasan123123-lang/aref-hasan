/**
 * Virus Propagation: the infection runs along the cables and sometimes leaps across the ring.
 * Protected machines stop it, infected ones recover, and no two rounds are the same.
 */
import { ink } from '../living/batch.ts';
import { between, ease, on, path, pick, prune, type Act, type Path, type Point } from './paint.ts';

const [COUNT, RADIUS, START] = [14, 6.2, -62];
const PROTECTED = new Set([3, 6, 9, 11]);
/** Shown as infected in the picture itself, so every outbreak starts there. */
const SOURCES = [0, 1, 13];
const EYE: Point = [8.2, -18.6, 11.4];
const angle = (i: number) => ((START + (i * 360) / COUNT) * Math.PI) / 180;

type Board = [Point, Point, Point, Point];
interface Machine {
  x: number;
  y: number;
  /** Which way the machine looks. */
  ox: number;
  oy: number;
  screen: Board;
  /** The side of the case that can be seen from here, and whether that is the screen's side. */
  shell: Board;
  faces: boolean;
  state: 'healthy' | 'ill' | 'immune';
  left: number;
  light: number;
  shield: number;
}
/** A machine as art/virus.py builds it: it looks outwards and leans back ten degrees. */
function machine(i: number): Machine {
  const [ox, oy] = [Math.cos(angle(i)), Math.sin(angle(i))];
  const [x, y] = [ox * RADIUS, oy * RADIUS];
  const lean = (-10 * Math.PI) / 180;
  const at = (side: number, front: number, up: number): Point => {
    const out = front + up * Math.sin(lean);
    return [x + ox * out - oy * side, y + oy * out + ox * side, 0.94 + up * Math.cos(lean)];
  };
  const board = (half: number, high: number, front: number): Board => [at(-half, front, high), at(half, front, high), at(-half, front, -high), at(half, front, -high)];
  const faces = (EYE[0] - x) * ox + (EYE[1] - y) * oy > 0;
  return {
    x, y, ox, oy, faces, screen: board(0.62, 0.39, 0.115), shell: board(0.72, 0.49, faces ? 0.08 : -0.08),
    state: 'healthy', left: 0, light: 0, shield: 0,
  };
}

export default function virus(): Act {
  const machines = Array.from({ length: COUNT }, (_, i) => machine(i));
  const packets: { way: Path; at: number; speed: number; to: number; leap: boolean }[] = [];
  let time = 0;
  let nextLeap = between(2, 4);

  const cable = (from: number, side: 1 | -1): Path =>
    path([0, 0.25, 0.5, 0.75, 1].map((t) => {
      const a = angle(from) + (side * t * Math.PI * 2) / COUNT;
      return [Math.cos(a) * RADIUS, Math.sin(a) * RADIUS, 0.09] as const;
    }), 0.3);
  const leap = (from: number, to: number, speed: number) => {
    const [a, b] = [machines[from]!, machines[to]!];
    const high = 0.9 + Math.hypot(b.x - a.x, b.y - a.y) * 0.19;
    const way = path([0, 0.25, 0.5, 0.75, 1].map((t) => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 1 + high * 4 * t * (1 - t)] as const), 0.4);
    packets.push({ way, at: 0, speed, to, leap: true });
  };
  const ill = (i: number) => SOURCES.includes(i) || machines[i]!.state === 'ill';
  const arrive = (i: number) => {
    const m = machines[i]!;
    if (PROTECTED.has(i)) m.shield = 1;
    else if (!SOURCES.includes(i) && m.state === 'healthy') Object.assign(m, { state: 'ill', left: between(5, 10) });
  };

  return {
    cameras: { virus: { from: EYE, to: [0.45, -0.75, 0.25], lens: 51, size: [2000, 1250], near: 12, far: 32 } },

    /** A touch sends the infection to the nearest machine. */
    poke(u, v, paint) {
      let [best, nearest] = [Infinity, 0];
      machines.forEach((m, i) => {
        const p = paint.see(m.x, m.y, 0.8);
        const d = Math.hypot(p.u - u, (p.v - v) * 0.6);
        if (d < best) [best, nearest] = [d, i];
      });
      const from = pick(SOURCES.filter((i) => i !== nearest));
      leap(from, nearest, 11);
    },

    play(paint, dt) {
      time += dt;
      machines.forEach((m, i) => {
        // An infected machine tries its two neighbours over and over.
        if (ill(i)) {
          for (const side of [1, -1] as const) {
            const to = (i + side + COUNT) % COUNT;
            const tried = packets.some((p) => p.to === to && !p.leap);
            if (!tried && !ill(to) && machines[to]!.state === 'healthy' && Math.random() < dt * 0.55) packets.push({ way: cable(i, side), at: 0, speed: between(1.5, 2.6), to, leap: false });
          }
        }
        if (m.state === 'healthy' || (m.left -= dt) > 0) return;
        Object.assign(m, m.state === 'ill' ? { state: 'immune', left: between(5, 9) } : { state: 'healthy' });
      });
      nextLeap -= dt;
      if (nextLeap < 0) {
        nextLeap = between(3, 7);
        const from = pick(machines.map((_, i) => i).filter(ill));
        const open = machines.map((_, i) => i).filter((i) => machines[i]!.state === 'healthy' && !ill(i) && Math.abs(i - from) % (COUNT - 1) > 2);
        if (open.length) leap(from, pick(open), between(5.5, 7.5));
      }

      for (const p of packets) {
        const before = p.at;
        p.at += p.speed * dt;
        paint.along(p.way, p.at - (p.leap ? 3.4 : 1.1), p.at, p.leap ? 0.09 : 0.13, (t) => ink(0.9, 0.3, 0.95 * t * t));
        if (p.at < p.way.length) {
          const { x, y, z } = on(p.way, p.at);
          paint.glow(x, y, z, 0.55, ink(1, 0.1, 0.55));
          paint.glow(x, y, z, 0.17, ink(0.35, 0.9, 1), 0.7);
        } else if (before < p.way.length) arrive(p.to);
      }
      prune(packets, (p) => p.at > p.way.length + 3.4);

      machines.forEach((m, i) => {
        // A screen flickers as it is taken over and fades slowly when the machine recovers.
        const goal = { healthy: 0, ill: 1, immune: 0.13 }[m.state];
        const flicker = m.state === 'ill' && m.light < 0.9 ? 0.45 + 0.55 * Math.abs(Math.sin(time * 31 + i)) : 1;
        m.light = ease(m.light, goal, goal > m.light ? 5 : 1.3, dt);
        const s = m.light * flicker;
        const breath = SOURCES.includes(i) ? 0.07 + 0.07 * Math.sin(time * 1.9 + i) : 0;
        if (s + breath > 0.01) {
          if (m.faces) paint.face(...m.screen, ink(1, 0.1, s * 0.92 + breath), ink(1, 0.02, s * 0.7 + breath));
          // Seen from behind, the light of the screen wraps around the case.
          if (m.faces) paint.glow(m.x, m.y, 0.95, 1.5, ink(1, 0, s * 0.3 + breath * 0.8));
          else paint.glow(m.x + m.ox * 0.5, m.y + m.oy * 0.5, 0.95, 1.75, ink(1, 0, s * 0.8), 1, -0.05);
          paint.pool(m.x + m.ox * 1.2, m.y + m.oy * 1.2, 1.9, ink(1, 0, s * 0.5 + breath));
          const rim = ink(0.9, 0.25, s * 0.85);
          const [a, b, c, d] = m.shell;
          for (const [from, to] of [[a, b], [b, d], [d, c], [c, a]] as const) paint.line(...from, ...to, 0.05, 0.05, rim, rim);
        }
        if (!PROTECTED.has(i)) return;
        // Protected: a small light patrols around the machine, and a dome flares up when something hits it.
        m.shield *= Math.exp(-dt * 1.5);
        const a = time * 0.8 + i;
        paint.ring(m.x, m.y, 0.07, 1.08, 0.06, ink(0.35, 0.6, 0.12 + m.shield * 0.8), 40);
        paint.ring(m.x, m.y, 0.07, 1.08, 0.09, ink(0.4, 0.7, 0.75), 9, a, a + 0.9);
        if (m.shield < 0.02) return;
        paint.ring(m.x, m.y, 0.07, 1.08 + (1 - m.shield) * 0.8, 0.09, ink(0.6, 0.5, m.shield), 40);
        for (const z of [0.5, 1, 1.5]) paint.ring(m.x, m.y, z, 1.08 * Math.sqrt(1 - (z / 1.9) ** 2), 0.05, ink(0.5, 0.5, m.shield * 0.7), 32);
      });
    },
  };
}
