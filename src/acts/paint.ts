/**
 * Paints moving light into a project picture, in the same space the picture was rendered in:
 * every act knows the camera of its Blender scene, and the picture's depth map hides
 * whatever passes behind something.
 */
export type Point = readonly [x: number, y: number, z: number];

/** The same numbers as in the `camera(...)` and `render(...)` calls of art/*.py. */
export interface Camera {
  from: Point;
  to: Point;
  lens: number;
  size: readonly [width: number, height: number];
  near: number;
  far: number;
}

/** How the picture is cropped and shifted on screen in this frame. */
export interface Frame {
  width: number;
  height: number;
  cover: readonly [number, number];
  tilt: readonly [number, number];
}

/** The animation of one project. */
export interface Act {
  /** One camera for each version of the picture, by file name. */
  cameras: Record<string, Camera>;
  /** Moves everything on by `dt` seconds and paints it. */
  play(paint: Paint, dt: number): void;
  /** The visitor touched the picture here (0 to 1 from the top left). */
  poke?(u: number, v: number, paint: Paint): void;
  /**
   * Recolours the picture itself: GLSL with `vec3 dress(vec3 color, float near, vec2 at)`,
   * and the current values of its vec2, vec3 and vec4 uniforms.
   */
  dress?: { code: string; values: Record<string, number[]> };
}

export const QUADS = 3200;
export const WORDS = 9; // x y, u v, depth, across along, softness, colour

const TAU = Math.PI * 2;
/** Width of Blender's camera sensor, in millimetres. */
const SENSOR = 36;

interface Seen {
  /** Pixels from the middle of the frame, y down. */
  x: number;
  y: number;
  /** Place in the whole picture, 0 to 1. */
  u: number;
  v: number;
  /** 1 at the near end of the depth map, 0 at the far end. */
  near: number;
  /** Pixels that one unit of the scene takes up here. */
  unit: number;
}
/** Right, up and ahead, as the camera sees them. */
function axesOf({ from, to }: Camera): number[] {
  const [x, y, z] = [0, 1, 2].map((i) => to[i]! - from[i]!) as [number, number, number];
  const [far, side] = [Math.hypot(x, y, z), Math.hypot(x, y)];
  const [fx, fy, fz, rx, ry] = [x / far, y / far, z / far, y / side, -x / side];
  return [rx, ry, 0, ry * fz, -rx * fz, rx * fy - ry * fx, fx, fy, fz];
}
/** For shaders: a coordinate at distance `d` through the pixel u, v is `[0] + d * ([1] + [2] * u + [3] * v)`. */
export function sight(camera: Camera, axis: 0 | 1 | 2): number[] {
  const { lens, size, from } = camera;
  const axes = axesOf(camera);
  const focal = (lens / SENSOR) * Math.max(size[0], size[1]);
  const [u, v] = [(size[0] / focal) * axes[axis]!, (-size[1] / focal) * axes[3 + axis]!];
  return [from[axis], axes[6 + axis]! - (u + v) / 2, u, v];
}

const seen = (): Seen => ({ x: 0, y: 0, u: 0, v: 0, near: 0, unit: 0 });

export class Paint {
  quads = 0;
  readonly floats = new Float32Array(QUADS * 4 * WORDS);
  private readonly inks = new Uint32Array(this.floats.buffer);
  private readonly camera: Camera;
  private readonly axes: number[];
  private frame: Frame = { width: 1, height: 1, cover: [1, 1], tilt: [0, 0] };
  private readonly a = seen();
  private readonly b = seen();
  private readonly c = seen();
  private readonly d = seen();
  private at = 0;

  constructor(camera: Camera) {
    this.camera = camera;
    this.axes = axesOf(camera);
  }

  begin(frame: Frame) {
    this.frame = frame;
    this.quads = 0;
  }

  /** Where a point of the scene appears. The result is reused by the next call. */
  see(x: number, y: number, z: number, out: Seen = this.a): Seen {
    const { from, lens, size, near, far } = this.camera;
    const { width, height, cover, tilt } = this.frame;
    const m = this.axes;
    const dx = x - from[0], dy = y - from[1], dz = z - from[2];
    const depth = dx * m[6]! + dy * m[7]! + dz * m[8]!;
    const focal = ((lens / SENSOR) * Math.max(size[0], size[1])) / depth;
    out.u = 0.5 + ((dx * m[0]! + dy * m[1]!) * focal) / size[0];
    out.v = 0.5 - ((dx * m[3]! + dy * m[4]! + dz * m[5]!) * focal) / size[1];
    out.near = Math.max(0, Math.min(1, (far - depth) / (far - near)));
    out.x = ((out.u - tilt[0] * (out.near - 0.45) - 0.5) / cover[0]) * width;
    out.y = ((out.v - tilt[1] * (out.near - 0.45) - 0.5) / cover[1]) * height;
    out.unit = (focal / size[0] / cover[0]) * width;
    return out;
  }

  private corner(p: Seen, dx: number, dy: number, across: number, along: number, soft: number, colour: number) {
    const { width, height, cover } = this.frame;
    const f = this.floats;
    const at = this.at++ * WORDS;
    f[at] = ((p.x + dx) * 2) / width;
    f[at + 1] = (-(p.y + dy) * 2) / height;
    f[at + 2] = p.u + (dx / width) * cover[0];
    f[at + 3] = p.v + (dy / height) * cover[1];
    f[at + 4] = p.near;
    f[at + 5] = across;
    f[at + 6] = along;
    f[at + 7] = soft;
    this.inks[at + 8] = colour;
  }

  /** A stroke of light. Widths are in units of the scene; softness 1 fades from the middle, 0 has a hard edge. */
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, wa: number, wb: number, ca: number, cb: number, soft = 0.9) {
    if (this.quads === QUADS || (ca >>> 24 === 0 && cb >>> 24 === 0)) return;
    const a = this.see(ax, ay, az, this.a);
    const b = this.see(bx, by, bz, this.b);
    const dx = b.x - a.x, dy = b.y - a.y;
    const long = Math.hypot(dx, dy);
    if (long < 0.01) return;
    const nx = -dy / long, ny = dx / long;
    const ha = Math.max(0.8, wa * a.unit * 0.5), hb = Math.max(0.8, wb * b.unit * 0.5);
    this.at = this.quads++ * 4;
    this.corner(a, nx * ha, ny * ha, 1, 0, soft, ca);
    this.corner(a, -nx * ha, -ny * ha, -1, 0, soft, ca);
    this.corner(b, nx * hb, ny * hb, 1, 0, soft, cb);
    this.corner(b, -nx * hb, -ny * hb, -1, 0, soft, cb);
  }

  /** A round light that always faces the reader. By default it shines from the surface of whatever it sits in. */
  glow(x: number, y: number, z: number, radius: number, colour: number, soft = 1, lift = 0.02) {
    if (this.quads === QUADS || colour >>> 24 === 0) return;
    const p = this.see(x, y, z, this.a);
    p.near += lift;
    const r = Math.max(1.4, radius * p.unit);
    this.at = this.quads++ * 4;
    this.corner(p, -r, -r, -1, -1, soft, colour);
    this.corner(p, r, -r, 1, -1, soft, colour);
    this.corner(p, -r, r, -1, 1, soft, colour);
    this.corner(p, r, r, 1, 1, soft, colour);
  }

  /** A round light lying on the ground. */
  pool(x: number, y: number, radius: number, colour: number) {
    if (this.quads === QUADS || colour >>> 24 === 0) return;
    const [p, q, r, s] = [
      this.see(x - radius, y - radius, 0.05, this.a), this.see(x + radius, y - radius, 0.05, this.b),
      this.see(x - radius, y + radius, 0.05, this.c), this.see(x + radius, y + radius, 0.05, this.d),
    ];
    this.at = this.quads++ * 4;
    this.corner(p, 0, 0, -1, -1, 1, colour);
    this.corner(q, 0, 0, 1, -1, 1, colour);
    this.corner(r, 0, 0, -1, 1, 1, colour);
    this.corner(s, 0, 0, 1, 1, 1, colour);
  }

  /** A lit surface: two corners at the top, then the two below them. */
  face(a: Point, b: Point, c: Point, d: Point, colour: number, bottom = colour) {
    if (this.quads === QUADS || (colour >>> 24 === 0 && bottom >>> 24 === 0)) return;
    const [p, q, r, s] = [this.see(...a, this.a), this.see(...b, this.b), this.see(...c, this.c), this.see(...d, this.d)];
    // Its edge is softened by a pixel or two; a negative softness marks a square shape.
    const size = Math.min(Math.hypot(q.x - p.x, q.y - p.y), Math.hypot(r.x - p.x, r.y - p.y));
    const soft = -Math.min(1, 3 / Math.max(3, size));
    this.at = this.quads++ * 4;
    this.corner(p, 0, 0, -1, -1, soft, colour);
    this.corner(q, 0, 0, 1, -1, soft, colour);
    this.corner(r, 0, 0, -1, 1, soft, bottom);
    this.corner(s, 0, 0, 1, 1, soft, bottom);
  }

  /** A circle lying on the ground, or part of one. */
  ring(x: number, y: number, z: number, radius: number, width: number, colour: number, steps = 44, from = 0, to = TAU) {
    let px = x + Math.cos(from) * radius, py = y + Math.sin(from) * radius;
    for (let i = 1; i <= steps; i++) {
      const a = from + ((to - from) * i) / steps;
      const qx = x + Math.cos(a) * radius, qy = y + Math.sin(a) * radius;
      this.line(px, py, z, qx, qy, z, width, width, colour, colour);
      px = qx;
      py = qy;
    }
  }

  /** Part of a path, coloured by a function that runs from 0 at its start to 1 at its end. */
  along(way: Path, from: number, to: number, width: number, shade: (t: number) => number) {
    const start = Math.max(0, from), end = Math.min(way.length, to);
    if (end - start < 0.001) return;
    const steps = Math.ceil((end - start) / way.grain);
    let { x, y, z } = on(way, start);
    let colour = shade((start - from) / (to - from));
    for (let i = 1; i <= steps; i++) {
      const s = start + ((end - start) * i) / steps;
      const p = on(way, s);
      const next = shade((s - from) / (to - from));
      this.line(x, y, z, p.x, p.y, p.z, width, width, colour, next);
      ({ x, y, z } = p);
      colour = next;
    }
  }
}

/* ── Paths ──────────────────────────────────────────────────────────────── */
export interface Path {
  length: number;
  /** How long a straight piece may be before it shows. */
  grain: number;
  points: Float32Array;
  /** Distance from the start at every point. */
  marks: Float32Array;
}

/** A smooth curve through the points, with the handles Blender gives its tubes. */
export function path(points: Point[], grain = 0.35): Path {
  const STEPS = 12;
  const mirrored = (p: Point, q: Point) => p.map((v, k) => 2 * v - q[k]!);
  const handles = points.map((p, i) => {
    const before = points[i - 1] ?? mirrored(p, points[i + 1]!);
    const after = points[i + 1] ?? mirrored(p, points[i - 1]!);
    const [come, go] = [p.map((v, k) => v - before[k]!), p.map((v, k) => after[k]! - v)];
    const [a, b] = [Math.hypot(...come) || 1, Math.hypot(...go) || 1];
    const lean = come.map((v, k) => v / a + go[k]! / b);
    const size = Math.hypot(...lean) * 2.5614 || 1;
    return { before: p.map((v, k) => v - (lean[k]! * a) / size), after: p.map((v, k) => v + (lean[k]! * b) / size) };
  });
  const curve = new Float32Array(((points.length - 1) * STEPS + 1) * 3);
  curve.set(points[0]!);
  for (let i = 0; i < points.length - 1; i++) {
    const [p, a, b, q] = [points[i]!, handles[i]!.after, handles[i + 1]!.before, points[i + 1]!];
    for (let step = 1; step <= STEPS; step++) {
      const t = step / STEPS, u = 1 - t;
      for (let k = 0; k < 3; k++) curve[(i * STEPS + step) * 3 + k] = u * u * u * p[k]! + 3 * u * u * t * a[k]! + 3 * u * t * t * b[k]! + t * t * t * q[k]!;
    }
  }
  const marks = new Float32Array(curve.length / 3);
  for (let i = 1; i < marks.length; i++) {
    const k = i * 3;
    marks[i] = marks[i - 1]! + Math.hypot(curve[k]! - curve[k - 3]!, curve[k + 1]! - curve[k - 2]!, curve[k + 2]! - curve[k - 1]!);
  }
  return { length: marks[marks.length - 1]!, grain, points: curve, marks };
}

const spot = { x: 0, y: 0, z: 0, dx: 0, dy: 0 };
/** The point at a distance from the start of a path, and its direction on the ground. The result is reused by the next call. */
export function on({ points, marks }: Path, distance: number) {
  let low = 0, high = marks.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (marks[middle]! <= distance) low = middle;
    else high = middle;
  }
  const t = Math.max(0, Math.min(1, (distance - marks[low]!) / (marks[high]! - marks[low]! || 1)));
  const a = low * 3, b = high * 3;
  const ex = points[b]! - points[a]!, ey = points[b + 1]! - points[a + 1]!;
  const long = Math.hypot(ex, ey) || 1;
  spot.x = points[a]! + ex * t;
  spot.y = points[a + 1]! + ey * t;
  spot.z = points[a + 2]! + (points[b + 2]! - points[a + 2]!) * t;
  spot.dx = ex / long;
  spot.dy = ey / long;
  return spot;
}

/* ── Small helpers the acts share ───────────────────────────────────────── */
export const between = (low: number, high: number) => low + Math.random() * (high - low);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Moves a value towards a goal at the same speed on every device. */
export const ease = (value: number, goal: number, rate: number, dt: number) => value + (goal - value) * (1 - Math.exp(-dt * rate));
/** Removes finished items without making a new list. */
export function prune<T>(list: T[], done: (item: T) => boolean) {
  for (let i = list.length - 1; i >= 0; i--) if (done(list[i]!)) list.splice(i, 1);
}
