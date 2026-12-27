/** What the network becomes in each part of the site. Edit this file to change shapes, places and brightness. */
import type { FigureName } from './shapes.ts';

export interface Scene {
  /** The first one is shown on arrival; if the reader stays, it turns into the others. */
  figures: FigureName[];
  /** Centre (from the middle, as a share of the screen) and radius (as a share of its shorter side). */
  wide: [x: number, y: number, radius: number];
  /** On phones held upright, and on upright tablets unless `tablet` says otherwise. */
  narrow: [x: number, y: number, radius: number];
  tablet?: [x: number, y: number, radius: number];
  /** Take the place of the 3D mark instead of `wide` and `narrow`. */
  aroundMark?: boolean;
  /** Brightness of the network and of the digital sea, from 0 to 1. */
  glow: number;
  sea: number;
  /** How many rings circle the figure, and pulses of light per second. */
  orbits: number;
  pulses: number;
}

const project = (figure: FigureName): Scene => ({
  figures: [figure], wide: [0.24, -0.06, 0.34], narrow: [0.12, -0.2, 0.46], glow: 0.9, sea: 0.35, orbits: 0, pulses: 8,
});

export const SCENES = {
  hero: { figures: ['globe', 'band', 'torus', 'helix', 'lattice'], wide: [0.2, -0.1, 0.5], narrow: [0, -0.2, 0.55], aroundMark: true, glow: 1, sea: 0.5, orbits: 2, pulses: 11 },
  about: { figures: ['helix', 'band'], wide: [0.1, 0.05, 0.46], narrow: [0, 0, 0.6], glow: 0.72, sea: 0, orbits: 0, pulses: 6 },
  work: { figures: ['pair'], wide: [0, 0.05, 0.4], narrow: [0, 0, 0.42], glow: 0.75, sea: 0.2, orbits: 0, pulses: 9 },
  projects: { figures: ['lattice', 'torus'], wide: [-0.33, 0.18, 0.3], narrow: [0, 0, 0.5], glow: 0.7, sea: 0.7, orbits: 0, pulses: 7 },
  skills: { figures: ['band', 'globe'], wide: [0.1, 0, 0.46], narrow: [0, 0, 0.56], glow: 0.66, sea: 0, orbits: 0, pulses: 7 },
  education: { figures: ['ring', 'torus'], wide: [0, 0.1, 0.46], narrow: [0, 0, 0.5], glow: 0.7, sea: 0.4, orbits: 0, pulses: 7 },
  contact: { figures: ['mark'], wide: [0.24, -0.12, 0.3], narrow: [0, -0.3, 0.4], tablet: [0.2, -0.3, 0.22], glow: 1, sea: 1, orbits: 2, pulses: 10 },
  campusworld: project('pair'),
  'smart-parking-escape': project('lot'),
  'mimo-ber-simulation': project('link'),
  'depth-parallax': project('layers'),
  'virus-propagation': project('ring'),
  story: { figures: ['band', 'globe', 'helix'], wide: [-0.3, 0.05, 0.36], narrow: [0, 0, 0.56], glow: 0.62, sea: 0.25, orbits: 0, pulses: 6 },
  try: { figures: ['lattice', 'torus'], wide: [0.3, -0.2, 0.3], narrow: [0, -0.2, 0.46], glow: 0.6, sea: 0.5, orbits: 0, pulses: 6 },
  missing: { figures: ['mark', 'globe'], wide: [0.2, 0, 0.32], narrow: [0, 0.2, 0.36], glow: 1, sea: 0.8, orbits: 2, pulses: 9 },
} satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;
export const isScene = (name: string | undefined): name is SceneName => name !== undefined && name in SCENES;

/** Blocks of text the network keeps clear of. */
export const TEXT = [
  '.hero-title', '.hero-tag', '.hero-row .actions', '.about-text', '.interests', '.featured-head > *', '.featured-body > div', '.tested', '.all-side', '.exhibit-text',
  '.skills header', '.skills .filter', '.groups', '.legend', '.about > h2', '.education > h2', '.degree', '.subjects', '.contact h2', '.contact-intro', '.contact-lead', '.contact-links',
  '.back', '.project-head .lead', '.project-head h1', '.facts', '.project-visual figcaption', '.story section', '.try header', '.next a > *', '.missing h1', '.missing p', '.footer',
].join(',');
