/**
 * The AH mark. A and H share one stem and one crossbar. The dot sits in the
 * upper half of the H: the dot of "aref.hasan", and together with the two stems
 * and the crossbar it also reads as a square Kufic ن, the last letter of حسن.
 * Units: 158 × 100, y pointing up.
 */
export const OUTLINE: [number, number][] = [
  [0, 0], [66, 100], [92, 100], [92, 43], [138, 43], [138, 100], [158, 100], [158, 0],
  [138, 0], [138, 26], [92, 26], [92, 0], [72, 0], [72, 26], [40.2, 26], [23, 0],
];
export const COUNTER: [number, number][] = [[51.4, 43], [72, 43], [72, 74.2]];
export const DOT = { x: 115, y: 78, r: 12.5 };

const path = (points: [number, number][]) => `M${points.map(([x, y]) => `${x} ${100 - y}`).join('L')}Z`;
export const OUTLINE_PATH = path(OUTLINE);
export const MARK_PATH = OUTLINE_PATH + path(COUNTER);
