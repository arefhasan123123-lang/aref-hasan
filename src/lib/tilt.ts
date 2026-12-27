/**
 * How a phone is held, from -1 to 1 on each axis. The pose it rests in counts as the middle.
 * iPhones only tell after the visitor has agreed to a question. The site never asks it:
 * nothing arrives there, and everything else moves all the same.
 */
export function onTilt(tell: (x: number, y: number) => void, signal: AbortSignal) {
  if (typeof DeviceOrientationEvent === 'undefined' || !matchMedia('(pointer: coarse)').matches) return;
  const unit = (v: number) => Math.max(-1, Math.min(1, v / 20));
  let rest: [number, number] | null = null;
  addEventListener('deviceorientation', ({ beta, gamma }) => {
    if (beta === null || gamma === null) return;
    const turn = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    const [c, s] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
    const [x, y] = [gamma * c + beta * s, beta * c - gamma * s];
    // Upright, the angles jump from one end to the other; start over there.
    if (!rest || Math.abs(x - rest[0]) > 60 || Math.abs(y - rest[1]) > 60) rest = [x, y];
    rest[0] += (x - rest[0]) * 0.005;
    rest[1] += (y - rest[1]) * 0.005;
    tell(unit(x - rest[0]), unit(y - rest[1]));
  }, { passive: true, signal });
}
