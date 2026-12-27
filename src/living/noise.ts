/** Simplex noise that also returns its slope, and curl noise made from two of those slopes. */

/** A small seeded generator (mulberry32), so the same seed always gives the same scene. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const perm = new Uint8Array(512);
{
  const next = random(20);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255]!;
}
// The twelve edge directions of a cube.
const GRAD = new Int8Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1,
  1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
]);

let value = 0;
let gx = 0;
let gy = 0;
let gz = 0;

function corner(i: number, j: number, k: number, x: number, y: number, z: number) {
  const t = 0.6 - x * x - y * y - z * z;
  if (t <= 0) return;
  const g = (perm[(i & 255) + perm[(j & 255) + perm[k & 255]!]!]! % 12) * 3;
  const a = GRAD[g]!, b = GRAD[g + 1]!, c = GRAD[g + 2]!;
  const dot = a * x + b * y + c * z;
  const t3 = t * t * t;
  const t4 = t3 * t;
  value += t4 * dot;
  const slope = -8 * t3 * dot;
  gx += t4 * a + slope * x;
  gy += t4 * b + slope * y;
  gz += t4 * c + slope * z;
}

/** Noise from -1 to 1. The slope at the same point stays in gx, gy, gz. */
export function simplex(x: number, y: number, z: number): number {
  const s = (x + y + z) / 3;
  const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
  const t = (i + j + k) / 6;
  const a = x - i + t, b = y - j + t, c = z - k + t;
  const i1 = a >= b && a >= c ? 1 : 0, j1 = b > a && b >= c ? 1 : 0, k1 = c > a && c > b ? 1 : 0;
  const i2 = a >= b || a >= c ? 1 : 0, j2 = b > a || b >= c ? 1 : 0, k2 = c > a || c > b ? 1 : 0;
  value = gx = gy = gz = 0;
  corner(i, j, k, a, b, c);
  corner(i + i1, j + j1, k + k1, a - i1 + 1 / 6, b - j1 + 1 / 6, c - k1 + 1 / 6);
  corner(i + i2, j + j2, k + k2, a - i2 + 1 / 3, b - j2 + 1 / 3, c - k2 + 1 / 3);
  corner(i + 1, j + 1, k + 1, a - 0.5, b - 0.5, c - 0.5);
  return value * 32;
}

/**
 * A flow without sources or sinks: the cross product of two noise slopes has no
 * divergence, so whatever drifts in it swirls and never piles up.
 */
export function curl(x: number, y: number, z: number, out: Float32Array | number[]): void {
  simplex(x, y, z);
  const a = gx, b = gy, c = gz;
  simplex(x + 31.4, y - 17.3, z + 47.9);
  const scale = 320;
  out[0] = (b * gz - c * gy) * scale;
  out[1] = (c * gx - a * gz) * scale;
  out[2] = (a * gy - b * gx) * scale;
}
