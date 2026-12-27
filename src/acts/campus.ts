/**
 * CampusWorld: the blue player talks, and only students close enough hear it and answer.
 * Meanwhile other visitors walk between the buildings, and windows light up and go dark.
 */
import { ink } from '../living/batch.ts';
import { between, ease, on, path, pick, prune, type Act, type Path, type Point } from './paint.ts';

const PLAYER = { x: 0.1, y: -2.3, z: 0.66 };
const REACH = 2.75;
const GROUND = 0.29;
/** Where the students within reach stand in art/campus.py. */
const STUDENTS = [[-1.1, -1.5], [1.35, -1.55], [0.75, -3.6], [-1.5, -3.2]] as const;

/* Every wall with windows, read row by row from the bottom: 1 is lit in the picture, 0 is dark. */
interface Wall { x: number; y: number; wide: number; tall: number; floors: number; side: boolean; bits: string }
const WALLS: Wall[] = [
  { x: -2.6, y: 4.27, wide: 11.5, tall: 2.5, floors: 4, side: false, bits: '0010100101001100111010100001011010001101101101111010010101111011111111011110010100010001' },
  { x: 3.18, y: 5.6, wide: 2.6, tall: 2.5, floors: 4, side: true, bits: '01111100011000011000' },
  { x: -4.6, y: 4.87, wide: 2.6, tall: 4.4, floors: 7, side: false, bits: '01111110111100010000000000011000001' },
  { x: 8.4, y: -5.43, wide: 4.6, tall: 1.7, floors: 3, side: false, bits: '000001111110000011111101111101' },
  { x: 10.73, y: -3.9, wide: 3, tall: 1.7, floors: 3, side: true, bits: '011011100011011101' },
  { x: -7.6, y: -7.43, wide: 5.4, tall: 1.5, floors: 2, side: false, bits: '0011010110000100010011' },
  { x: -4.87, y: -6.2, wide: 2.4, tall: 1.5, floors: 2, side: true, bits: '01000000' },
];
interface Pane { corners: [Point, Point, Point, Point]; light: number; goal: number; until: number }
const darkPanes = (): Pane[] =>
  WALLS.flatMap(({ x, y, wide, tall, floors, side, bits }) => {
    const [w, h, bays] = [wide * 0.92, tall * 0.88, bits.length / floors];
    return [...bits].flatMap((bit, i) => {
      if (bit === '1') return [];
      const middle = (((i % bays) + 0.5) / bays) * w - w / 2;
      const z = 0.32 + ((Math.floor(i / bays) + 0.5) * h) / floors;
      const [half, up] = [(w / bays) * 0.31, (h / floors) * 0.26];
      const at = (a: number, b: number): Point => (side ? [x, y + middle + a * half, z + b * up] : [x + middle + a * half, y, z + b * up]);
      return [{ corners: [at(-1, 1), at(1, 1), at(-1, -1), at(1, -1)] as Pane['corners'], light: 0, goal: 0, until: 0 }];
    });
  });

/* The door at the end of every path, and where that path meets the plaza. */
const GATES: [door: Point, plaza: Point][] = [
  [[-7.1, -1.7, GROUND], [-4, -1.7, GROUND]],
  [[-0.6, 3.05, GROUND], [-0.6, 1.4, GROUND]],
  [[10, -1.7, GROUND], [2.9, -1.7, GROUND]],
  [[-0.6, -9.3, GROUND], [-0.6, -5, GROUND]],
];
interface Walker { way: Path; gone: number; speed: number; link: number }
function walk(): Walker {
  const from = pick(GATES);
  const to = pick(GATES.filter((g) => g !== from));
  const angle = between(0, Math.PI * 2);
  const across: Point = [-0.6 + Math.cos(angle) * between(0.8, 2.6), -1.7 + Math.sin(angle) * between(0.8, 2.4), GROUND];
  return { way: path([from[0], from[1], across, to[1], to[0]], 0.5), gone: 0, speed: between(0.55, 1), link: 0 };
}

export default function campus(): Act {
  const students = STUDENTS.map(([x, y]) => ({ x, y, z: 0.86, heard: 0, voice: 0 }));
  const windows = darkPanes();
  const walkers = Array.from({ length: 6 }, (_, i) => ({ ...walk(), gone: i * 2.4 }));
  const waves: { x: number; y: number; radius: number; reach: number; power: number }[] = [];
  let time = 0;

  /* The conversation: somebody speaks for a moment, then somebody within reach answers. */
  let speaker = -1; // -1 is the player, otherwise a student
  let speaking = 0;
  let pause = 0.4;
  let nextWave = 0;
  const say = (power: number) => {
    const who = students[speaker] ?? PLAYER;
    waves.push({ x: who.x, y: who.y, radius: 0.3, reach: speaker < 0 ? 4.1 : 2.3, power });
  };
  const talk = (dt: number) => {
    if (pause > 0) {
      pause -= dt;
      if (pause <= 0) speaking = speaker < 0 ? between(1.4, 3.4) : between(0.9, 2);
      return;
    }
    speaking -= dt;
    nextWave -= dt;
    if (nextWave <= 0) {
      say(between(0.6, 1));
      nextWave = between(0.3, 0.62);
    }
    if (speaking > 0) return;
    const answer = speaker < 0 || Math.random() < 0.4;
    speaker = answer ? Math.floor(Math.random() * students.length) : -1;
    pause = answer ? between(0.3, 0.8) : between(0.7, 2.2);
  };

  return {
    cameras: {
      campus: { from: [13.8, -25.6, 14.6], to: [0.6, 1.15, 0.75], lens: 53, size: [2400, 1200], near: 21, far: 43 },
      'campus-tall': { from: [9.6, -20.5, 15.5], to: [0.1, -0.7, 0.3], lens: 66, size: [1200, 1500], near: 16, far: 36 },
    },

    /** A touch makes the nearest person speak up. */
    poke(u, v, paint) {
      let best = Infinity;
      [PLAYER, ...students].forEach((p, i) => {
        const at = paint.see(p.x, p.y, p.z);
        const d = Math.hypot(at.u - u, at.v - v);
        if (d < best) [best, speaker] = [d, i - 1];
      });
      pause = 0;
      speaking = 1.4;
      nextWave = 0.35;
      say(1.5);
    },

    play(paint, dt) {
      time += dt;
      talk(dt);

      // Windows change a few at a time, each at its own moment.
      for (const w of windows) {
        if (time > w.until) {
          w.goal = !w.goal && Math.random() < 0.2 ? between(0.55, 1) : 0;
          w.until = time + between(4, w.goal ? 26 : 34);
        }
        w.light = ease(w.light, w.goal, 1.6, dt);
        if (w.light > 0.02) paint.face(...w.corners, ink(0.12, 0.5, w.light * 0.8));
      }

      for (const w of waves) {
        const before = w.radius;
        w.radius += dt * 1.9;
        if (w.radius >= w.reach) continue;
        const s = w.power * (1 - w.radius / w.reach) ** 1.3;
        paint.ring(w.x, w.y, GROUND, w.radius, 0.075, ink(0.95, 0.4, s), 52);
        paint.ring(w.x, w.y, GROUND, w.radius - 0.06, 0.34, ink(1, 0, s * 0.3), 40);
        for (const p of students) {
          const d = Math.hypot(p.x - w.x, p.y - w.y);
          if (d > before && d <= w.radius) p.heard = Math.max(p.heard, s * 1.6);
        }
      }
      prune(waves, (w) => w.radius >= w.reach);

      const voice = speaker < 0 && pause <= 0 ? 0.6 + 0.4 * Math.sin(time * 19) * Math.sin(time * 7.3) : 0;
      paint.pool(PLAYER.x, PLAYER.y, 1.9 + voice * 0.5, ink(1, 0, 0.16 + voice * 0.3));
      paint.glow(PLAYER.x, PLAYER.y, PLAYER.z, 0.85 + voice * 0.25, ink(1, 0, 0.1 + voice * 0.16));

      students.forEach((p, i) => {
        const talks = speaker === i && pause <= 0;
        p.heard *= Math.exp(-dt * 1.5);
        p.voice = ease(p.voice, talks ? 1 : 0, 6, dt);
        const live = Math.min(1, p.heard + p.voice);
        paint.glow(p.x, p.y, p.z, 0.42, ink(0.6, 0.5, live * 0.75));
        paint.ring(p.x, p.y, GROUND, 0.27, 0.05, ink(0.7, 0.5, live * 0.9), 20);
        // The line of voice between this student and the player: light runs from whoever speaks.
        const [dx, dy, dz] = [PLAYER.x - p.x, PLAYER.y - p.y, PLAYER.z - p.z];
        const lift = (q: number) => p.z + dz * q + 2.2 * q * (1 - q);
        const flow = (q: number) => (0.1 + live * 0.75) * (0.35 + 0.65 * Math.max(0, Math.sin((q * (p.voice > 0.3 ? -1 : 1) + time * 1.5) * 11)) ** 3);
        for (let k = 0; k < 14; k++) {
          const [s, t] = [k / 14, (k + 1) / 14];
          paint.line(p.x + dx * s, p.y + dy * s, lift(s), p.x + dx * t, p.y + dy * t, lift(t), 0.05, 0.05, ink(0.8, 0.45, flow(s)), ink(0.8, 0.45, flow(t)));
        }
      });

      walkers.forEach((w, i) => {
        w.gone += w.speed * dt * (0.85 + 0.3 * Math.sin(time * 0.7 + i * 2));
        if (w.gone > w.way.length + 1.6) Object.assign(w, walk());
        const { x, y } = on(w.way, Math.min(w.gone, w.way.length));
        const seen = Math.max(0, Math.min(1, w.gone / 0.8, (w.way.length + 0.8 - w.gone) / 0.8));
        paint.along(w.way, w.gone - 1.5, w.gone, 0.085, (t) => ink(0.75, 0.3, seen * 0.62 * t * t));
        paint.glow(x, y, GROUND + 0.12, 0.42, ink(0.9, 0.1, seen * 0.4));
        paint.glow(x, y, GROUND + 0.16, 0.14, ink(0.4, 0.85, seen), 0.7);
        // Within reach the walker is connected too.
        w.link = ease(w.link, Math.hypot(x - PLAYER.x, y - PLAYER.y) < REACH ? 1 : 0, 3.5, dt);
        if (w.link > 0.02) paint.line(x, y, GROUND + 0.16, PLAYER.x, PLAYER.y, PLAYER.z, 0.045, 0.045, ink(0.9, 0.3, w.link * seen * 0.6), ink(1, 0.1, w.link * seen * 0.2));
      });
    },
  };
}
