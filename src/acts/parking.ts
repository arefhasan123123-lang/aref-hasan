/**
 * Smart Parking Escape: the plan, played out by outlines of light. The two cars in the way
 * move to the free bays, the requested car leaves, and the others return in reverse order.
 */
import { ink } from '../living/batch.ts';
import { between, ease, on, path, prune, type Act, type Paint, type Path } from './paint.ts';

/* The outline of a car, from the same profiles as art/parking.py. Its front points towards -y. */
type Profile = [y: number, z: number][];
const BODY: Profile = [[-2.12, 0.34], [-2.18, 0.62], [-2.05, 0.8], [-1, 0.94], [1.35, 0.98], [2.05, 0.92], [2.16, 0.66], [2.08, 0.34]];
const CABIN: Profile = [[-1.05, 0.88], [-0.35, 1.4], [0.85, 1.43], [1.62, 0.92]];
type Edge = [ax: number, ay: number, az: number, bx: number, by: number, bz: number];
type Corner = [x: number, y: number, z: number];

function outline(profile: Profile, width: number, taper: number, closed: boolean): Edge[] {
  const heights = profile.map(([, z]) => z);
  const [low, top] = [Math.min(...heights), Math.max(...heights)];
  const at = (side: number, [y, z]: Profile[number]): Corner => [side * (width / 2 + 0.02 - taper * ((z - low) / (top - low))), y * 1.012, z + 0.015];
  return profile.flatMap((p, i) => {
    const next = profile[i + 1] ?? (closed ? profile[0] : undefined);
    const across: Edge = [...at(-1, p), ...at(1, p)];
    return next ? [across, [...at(-1, p), ...at(-1, next)], [...at(1, p), ...at(1, next)]] : [across];
  });
}
const EDGES = [...outline(BODY, 1.84, 0.07, true), ...outline(CABIN, 1.62, 0.2, false)];

interface Ghost { way: Path; at: number; light: number; goal: number; blue: number; lamps: number }
const ghost = (blue: number, points: [x: number, y: number][]): Ghost => ({
  way: path(points.map(([x, y]) => [x, y, 0.05] as const), 0.4), at: 0, light: 0, goal: 0, blue, lamps: 0,
});

function drawCar(paint: Paint, g: Ghost) {
  if (g.light < 0.01) return;
  const { x, y, dx, dy } = on(g.way, g.at);
  // Turned until its front looks along the path.
  const [cos, sin] = [-dy, dx];
  const colour = ink(g.blue, 0.62 - g.blue * 0.3, g.light * 0.9);
  paint.pool(x, y, 2.9, ink(1, 0, g.light * 0.4));
  for (const [ax, ay, az, bx, by, bz] of EDGES) {
    paint.line(x + ax * cos - ay * sin, y + ax * sin + ay * cos, az, x + bx * cos - by * sin, y + bx * sin + by * cos, bz, 0.055, 0.055, colour, colour);
  }
  // Two beams on the ground ahead of it.
  const beam = ink(0.55, 0.5, g.light * g.lamps * 0.42);
  for (const side of [-0.62, 0.62]) {
    const [fx, fy] = [x + side * cos + 2.2 * sin, y + side * sin - 2.2 * cos];
    paint.line(fx, fy, 0.06, fx + 3.4 * sin, fy - 3.4 * cos, 0.06, 0.4, 1.7, beam, 0);
  }
}

export default function parking(): Act {
  // Both routes are the blue lines painted in the picture; each car joins its line from its own place.
  const first = ghost(0.35, [[0, 0], [0, -2.5], [0.6, -4], [4, -4.5], [7, -4.2], [7.9, -2.6], [7.9, 0.9]]);
  const second = ghost(0.35, [[0, 5.15], [0, 1], [-0.35, -2.5], [0.2, -4.7], [4, -5.35], [9.6, -5], [11.1, -2.9], [11.1, 0.9]]);
  const wanted = ghost(1, [[0, 10.3], [0, 4], [-0.1, -2.4], [-1.9, -5], [-7, -5.6], [-17, -5.6]]);
  const cars = [first, second, wanted];
  /** Where the painted line begins on the way of the first and the second car. */
  const joins = [2.5, 7.7];
  const rings: { x: number; y: number; age: number; size: number }[] = [];
  const ping = (x: number, y: number, size: number) => rings.push({ x, y, age: 0, size });
  let time = 0;
  let call = 0;
  let step = 0; // seconds in the current frame, for the script below

  function* wait(seconds: number) {
    for (let t = 0; t < seconds; t += step) yield;
  }
  function* drive(car: Ghost, seconds: number, back = false) {
    car.goal = 1;
    const end = car.way.length - (car === wanted ? 0 : 0.75); // the ring in each bay marks where its middle comes to rest
    for (let t = 0; t < 1; t += step / seconds) {
      const s = t * t * t * (t * (6 * t - 15) + 10);
      car.at = end * (back ? 1 - s : s);
      car.lamps = ease(car.lamps, back ? 0 : 1, 4, step);
      yield;
    }
  }
  /** One round of the plan after another, with pauses of a different length every time. */
  function* plan() {
    for (;;) {
      for (const c of cars) Object.assign(c, { at: 0, goal: 0, lamps: 0 });
      yield* wait(between(0.5, 1.4));
      wanted.goal = 0.95;
      ping(0, 10.3, 2.8);
      yield* wait(1.1);
      // It looks down the lane and finds what is in the way.
      second.goal = 0.8;
      ping(0, 5.15, 2.2);
      yield* wait(0.55);
      first.goal = 0.8;
      ping(0, 0, 2.2);
      yield* wait(between(0.7, 1.2));
      yield* drive(first, between(3, 3.6));
      ping(7.9, 0.9, 1.7);
      yield* wait(0.25);
      yield* drive(second, between(3.8, 4.5));
      ping(11.1, 0.9, 1.7);
      yield* wait(0.4);
      yield* drive(wanted, between(3.4, 4));
      wanted.goal = 0;
      yield* wait(between(0.4, 1));
      yield* drive(second, 3.6, true);
      second.goal = 0.25;
      yield* drive(first, 3, true);
      for (const c of cars) c.goal = 0;
      yield* wait(between(1.4, 3.2));
    }
  }
  let script = plan();

  return {
    cameras: { parking: { from: [16.8, -21, 20.5], to: [3.55, 1.15, 0.2], lens: 50, size: [2000, 1250], near: 24, far: 48 } },

    /** A touch asks for the car again. */
    poke() {
      script = plan();
      call = 1;
    },

    play(paint, dt) {
      time += dt;
      step = dt;
      script.next();
      call *= Math.exp(-dt * 1.6);

      // Light keeps running along both routes, and the part a car has covered stays lit.
      [first, second].forEach((c, i) => {
        const from = joins[i]!;
        const long = c.way.length - from;
        for (let k = 0; k < 3; k++) {
          const s = from + ((time * (1.7 + i * 0.35) + (k * long) / 3 + 0.6 * Math.sin(time * 0.6 + k)) % long);
          paint.along(c.way, Math.max(from, s - 1.5), s, 0.16, (t) => ink(0.7, 0.55, 0.85 * t * t));
          const { x, y } = on(c.way, s);
          paint.glow(x, y, 0.08, 0.34, ink(0.9, 0.3, 0.55));
        }
        if (c.at > from) paint.along(c.way, from, c.at, 0.13, () => ink(0.85, 0.3, 0.5 * c.light));
      });

      paint.glow(0, 10.5, 2.55, 1.5 + 0.18 * Math.sin(time * 1.7), ink(1, 0.05, 0.24 + 0.08 * Math.sin(time * 2.3) + call * 0.4));
      for (const r of rings) {
        r.age += dt / 1.5;
        if (r.age < 1) paint.ring(r.x, r.y, 0.06, 0.3 + r.size * (1 - (1 - r.age) ** 2), 0.1, ink(0.85, 0.35, 0.9 * (1 - r.age) ** 1.6), 40);
      }
      prune(rings, (r) => r.age >= 1);

      for (const c of cars) {
        c.light = ease(c.light, c.goal, c.goal > c.light ? 5 : 2.4, dt);
        drawCar(paint, c);
      }
    },
  };
}
