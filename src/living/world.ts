/** What every moving part shares: the screen, the clock, the visitor's hand and the light. */
import type { Built } from './shapes.ts';

/** A ripple that spreads from a tap, a click or the blue dot. */
export interface Wave {
  x: number;
  y: number;
  radius: number;
  power: number;
}

/** Pixels, with the middle of the screen at 0,0 and z towards the reader. */
export interface World {
  width: number;
  height: number;
  /** Distance from the eye to the screen: smaller means stronger perspective. */
  focal: number;
  time: number;
  dt: number;
  /** The eye moves a little sideways; near things shift more than far ones. */
  lean: { x: number; y: number };
  /** The pointer or the finger. `grip` runs from 0 (away) to 1 (here now), `gather` rises while it is held down. */
  hand: { x: number; y: number; vx: number; vy: number; grip: number; reach: number; gather: number };
  waves: Wave[];
  /** The blue light and its strength. */
  lamp: { x: number; y: number; z: number; power: number };
  /** Overall brightness of the network, set by the section on screen. */
  glow: number;
  /** Pixels scrolled since the last frame. */
  shift: number;
  /** 1 in the open, lower where there is text to read. */
  calm: (x: number, y: number) => number;
}

/** A figure held at one place: its nodes, its rotation times its size, and its centre. */
export interface Stand {
  built: Built;
  turn: Float32Array;
  size: number;
  x: number;
  y: number;
  z: number;
}

/** A figure on its way to another one. */
export interface Aim {
  from: Stand;
  to: Stand;
  mix: number;
}

export const clamp = (v: number, low = 0, high = 1) => (v < low ? low : v > high ? high : v);
export const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
