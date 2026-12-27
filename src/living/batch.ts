/** One frame's shapes, ready for either renderer. Positions are pixels from the middle of the screen. */
const LINES = 3400;
const SPRITES = 1500;
const TRIANGLES = 1100;

export const LINE_WORDS = 8; // ax ay bx by, width a, width b, colour a, colour b
export const SPRITE_WORDS = 5; // x y radius softness colour
export const TRIANGLE_WORDS = 9; // (x y colour) three times

const SILVER = [142, 166, 212] as const;
const BLUE = [48, 112, 255] as const;
const WHITE = [236, 242, 255] as const;

/**
 * Silver turning blue and then white, packed into 32 bits. The light is added to
 * the page, so the colour is multiplied by its strength and alpha is its peak.
 */
export function ink(blue: number, white: number, strength: number): number {
  const a = strength > 1 ? 1 : strength;
  const b = blue < 0 ? 0 : blue > 1 ? 1 : blue;
  const w = white < 0 ? 0 : white > 1 ? 1 : white;
  let r = SILVER[0] + (BLUE[0] - SILVER[0]) * b;
  let g = SILVER[1] + (BLUE[1] - SILVER[1]) * b;
  let l = SILVER[2] + (BLUE[2] - SILVER[2]) * b;
  r = (r + (WHITE[0] - r) * w) * a;
  g = (g + (WHITE[1] - g) * w) * a;
  l = (l + (WHITE[2] - l) * w) * a;
  const top = r > g ? (r > l ? r : l) : g > l ? g : l;
  return ((top + 0.5) << 24) | ((l + 0.5) << 16) | ((g + 0.5) << 8) | (r + 0.5);
}

export class Batch {
  lines = 0;
  sprites = 0;
  triangles = 0;
  readonly line32 = new Float32Array(LINES * LINE_WORDS);
  readonly lineInk = new Int32Array(this.line32.buffer);
  readonly sprite32 = new Float32Array(SPRITES * SPRITE_WORDS);
  readonly spriteInk = new Int32Array(this.sprite32.buffer);
  readonly triangle32 = new Float32Array(TRIANGLES * TRIANGLE_WORDS);
  readonly triangleInk = new Int32Array(this.triangle32.buffer);

  clear() {
    this.lines = this.sprites = this.triangles = 0;
  }

  line(ax: number, ay: number, bx: number, by: number, wa: number, wb: number, ca: number, cb: number) {
    if (this.lines === LINES) return;
    const at = this.lines++ * LINE_WORDS;
    const f = this.line32;
    f[at] = ax;
    f[at + 1] = ay;
    f[at + 2] = bx;
    f[at + 3] = by;
    f[at + 4] = wa;
    f[at + 5] = wb;
    this.lineInk[at + 6] = ca;
    this.lineInk[at + 7] = cb;
  }

  /** softness 0 is a crisp disc, 1 a glow that fades out from the middle. */
  sprite(x: number, y: number, radius: number, softness: number, colour: number) {
    if (this.sprites === SPRITES) return;
    const at = this.sprites++ * SPRITE_WORDS;
    const f = this.sprite32;
    f[at] = x;
    f[at + 1] = y;
    f[at + 2] = radius;
    f[at + 3] = softness;
    this.spriteInk[at + 4] = colour;
  }

  triangle(ax: number, ay: number, ca: number, bx: number, by: number, cb: number, cx: number, cy: number, cc: number) {
    if (this.triangles === TRIANGLES) return;
    const at = this.triangles++ * TRIANGLE_WORDS;
    const f = this.triangle32;
    const c = this.triangleInk;
    f[at] = ax;
    f[at + 1] = ay;
    c[at + 2] = ca;
    f[at + 3] = bx;
    f[at + 4] = by;
    c[at + 5] = cb;
    f[at + 6] = cx;
    f[at + 7] = cy;
    c[at + 8] = cc;
  }
}
