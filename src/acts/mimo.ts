/**
 * MIMO & BER: every symbol leaves one transmit rod on four paths at once and reaches
 * each receiver at a different moment and strength. Now and then a bit arrives wrong.
 */
import { ink } from '../living/batch.ts';
import { simplex } from '../living/noise.ts';
import { between, on, path, prune, type Act } from './paint.ts';

const HEIGHT = 3.9;
const row = (i: number) => -3.3 + i * 2.2;
/* Lift and sideways bend of the sixteen paths: the seeded values of art/mimo.py. */
const SHAPE = [
  [2.895, 0.991], [2.58, 0.416], [1.531, -0.541], [1.478, -0.86], [2.433, -0.199], [2.593, -0.227], [2.816, 0.695], [0.901, -0.581],
  [2.721, -0.06], [2.861, -0.205], [1.046, 0.259], [2.457, -0.46], [1.074, -0.335], [2.828, 0.516], [1.136, -0.507], [1.102, -0.88],
] as const;
/** The thick blue one, from the first rod to the second receiver. */
const STRONG = 1;

export default function mimo(): Act {
  const paths = SHAPE.map(([lift, bend], k) => {
    const [i, j] = [k >> 2, k % 4];
    return path(Array.from({ length: 9 }, (_, n) => {
      const t = n / 8;
      const arc = Math.sin(Math.PI * t);
      const wobble = 0.1 * Math.sin(t * Math.PI * 6 + i + j) * arc;
      return [-6 + 12 * t, row(i) + (row(j) - row(i)) * t + bend * arc + wobble, HEIGHT + lift * arc * 0.75] as const;
    }), 0.55);
  });
  const pulses: { path: number; at: number; speed: number; power: number; wrong: boolean }[] = [];
  const senders = [0, 1, 2, 3].map((i) => ({ wait: 0.3 + i * 0.7, charge: 0 }));
  const receivers = [0, 1, 2, 3].map(() => ({ flash: 0, wrong: 0, drop: 9 }));
  let time = 0;

  const send = (i: number) => {
    for (let j = 0; j < 4; j++) {
      const strong = i * 4 + j === STRONG;
      pulses.push({ path: i * 4 + j, at: 0, speed: between(6.4, 8.6), power: strong ? 1 : between(0.45, 0.95), wrong: !strong && Math.random() < 0.1 });
    }
  };

  return {
    cameras: { mimo: { from: [8.8, -21, 9.8], to: [0.35, 0, 2.55], lens: 52, size: [2000, 1250], near: 15, far: 32 } },

    /** A touch sends from all four rods, almost at once. */
    poke: () => senders.forEach((s) => (s.charge = Math.max(s.charge, between(0.55, 0.9)))),

    play(paint, dt) {
      time += dt;
      senders.forEach((s, i) => {
        s.wait -= dt;
        if (s.wait < 0 && !s.charge) s.charge = 0.01;
        if (!s.charge) return;
        // The rod charges ring by ring, then fires.
        s.charge += dt * 1.5;
        const y = row(i);
        for (let k = 0; k < 5; k++) {
          const lit = Math.max(0, 1 - Math.abs(s.charge * 6.5 - k - 0.6) / 1.5);
          paint.ring(-6, y, 1.05 + k * 0.2, 0.18, 0.06, ink(0.8, 0.45, lit), 18);
        }
        const rise = Math.max(0, (s.charge - 0.55) / 0.45);
        if (rise) paint.line(-6, y, 2 + rise * 1.2, -6, y, 2 + rise * 1.9, 0.1, 0.18, 0, ink(0.8, 0.5, rise));
        paint.glow(-6, y, HEIGHT, 0.75, ink(0.9, 0.25, rise * rise * 0.9));
        if (s.charge < 1) return;
        send(i);
        s.charge = 0;
        s.wait = between(0.5, 2.6);
      });

      // The channel is never still: every path fades in and out on its own.
      paths.forEach((p, k) => {
        const gain = 0.5 + 0.5 * simplex(k * 7.3, time * 0.22, 0);
        const strong = k === STRONG;
        paint.along(p, 0, p.length, strong ? 0.12 : 0.05, (t) => ink(strong ? 1 : 0.65, 0.12, 0.36 * gain * gain * (0.55 + 0.45 * Math.sin(t * 9 - time * 2.4 + k))));
      });

      for (const p of pulses) {
        const way = paths[p.path]!;
        const before = p.at;
        p.at += p.speed * dt;
        // A wrong bit flickers white before it lands.
        const shake = p.wrong && p.at > way.length * 0.55 ? 0.35 + 0.65 * Math.abs(Math.sin(time * 34)) : 1;
        paint.along(way, p.at - 2.6, p.at, 0.13, (t) => ink(p.wrong ? 0.1 : 0.85, p.wrong ? 0.85 : 0.4, p.power * shake * t * t));
        if (p.at < way.length) {
          const { x, y, z } = on(way, p.at);
          paint.glow(x, y, z, 0.5, ink(1, 0.1, p.power * 0.5 * shake));
          paint.glow(x, y, z, 0.17, ink(0.3, 0.9, p.power * shake), 0.7);
        } else if (before < way.length) {
          const r = receivers[p.path % 4]!;
          r.flash = Math.min(1.4, r.flash + p.power * 0.8);
          r.wrong = p.wrong ? 1 : r.wrong;
          r.drop = 0;
        }
      }
      prune(pulses, (p) => p.at > paths[p.path]!.length + 2.6);

      receivers.forEach((r, j) => {
        const y = row(j);
        r.flash *= Math.exp(-dt * 3.2);
        r.wrong *= Math.exp(-dt * 2);
        r.drop += dt * 2;
        paint.glow(6, y, HEIGHT, 0.95, ink(0.95 - r.wrong * 0.8, 0.2 + r.wrong * 0.6, Math.min(1, r.flash) * 0.85));
        // What was received runs down the rod and spreads at its foot.
        if (r.drop < 1) paint.line(6, y, HEIGHT - 0.3 - r.drop * 2.6, 6, y, HEIGHT + 0.3 - r.drop * 2.6, 0.12, 0.05, ink(0.75, 0.5, 0.9 * (1 - r.drop * 0.5)), 0);
        const spread = (r.drop - 1) / 1.4;
        if (spread > 0 && spread < 1) paint.ring(6, y, 0.05, 0.55 + spread * 1.5, 0.07, ink(0.9, 0.2, 0.8 * (1 - spread) ** 1.6), 36);
      });
    },
  };
}
