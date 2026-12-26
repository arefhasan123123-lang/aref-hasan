/**
 * The ring-network model from the original project. States: 0 healthy,
 * 1 infected, 2 protected, 3 isolated, 4 recovered. Every step applies spread,
 * detection and repair to the state at the start of that step.
 */
export type State = 0 | 1 | 2 | 3 | 4;
export interface Rates {
  infection: number;
  detection: number;
  recovery: number;
}
const chance = (percent: number) => Math.random() * 100 < percent;

export function start(size: number, protection: number): State[] {
  const nodes: State[] = Array.from({ length: size }, (_, i) => (i === 0 ? 1 : 0));
  const healthy = Array.from({ length: size - 1 }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  healthy.slice(0, Math.round((size * protection) / 100)).forEach((i) => (nodes[i] = 2));
  return nodes;
}

export function advance(nodes: State[], rates: Rates): State[] {
  const next = [...nodes];
  const n = nodes.length;
  nodes.forEach((state, i) => {
    if (state !== 1) return;
    for (const j of [(i + 1) % n, (i + n - 1) % n]) {
      if (nodes[j] === 0 && chance(rates.infection)) next[j] = 1;
    }
  });
  nodes.forEach((state, i) => {
    if (state === 1 && chance(rates.detection)) next[i] = 3;
    if (state === 3 && chance(rates.recovery)) next[i] = 4;
  });
  return next;
}
