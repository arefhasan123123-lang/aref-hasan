/**
 * Monte Carlo bit error rate for BPSK over Rayleigh fading with AWGN.
 * Same model as the original project: total transmit power 1 shared by the
 * antennas, noise power 1/SNR per receive antenna, channel known at the receiver.
 */
export type Detector = 'siso' | 'zf' | 'mmse' | 'ml';
export const DETECTORS: Detector[] = ['siso', 'zf', 'mmse', 'ml'];

let spare: number | null = null;
function normal(): number {
  if (spare !== null) {
    const s = spare;
    spare = null;
    return s;
  }
  const r = Math.sqrt(-2 * Math.log(1 - Math.random()));
  const a = 2 * Math.PI * Math.random();
  spare = r * Math.sin(a);
  return r * Math.cos(a);
}

/** Counts bit errors per detector over `trials` channel uses. SISO sends 1 bit, 2×2 sends 2. */
export function countErrors(snrDb: number, trials: number): Record<Detector, number> {
  const snr = 10 ** (snrDb / 10);
  const noise = Math.sqrt(0.5 / snr);
  const h = Math.SQRT1_2;
  const errors = { siso: 0, zf: 0, mmse: 0, ml: 0 };
  const weight = 2 / snr;

  for (let n = 0; n < trials; n++) {
    // SISO: decide on Re(conj(h)·y)
    const s = Math.random() < 0.5 ? -1 : 1;
    const hr = normal() * h;
    const hi = normal() * h;
    if ((hr * (hr * s + normal() * noise) + hi * (hi * s + normal() * noise)) * s <= 0) errors.siso++;

    // 2×2: y = H·x + n with x = ±1/√2
    const a = Math.random() < 0.5 ? -h : h;
    const b = Math.random() < 0.5 ? -h : h;
    const [r11, i11, r12, i12] = [normal() * h, normal() * h, normal() * h, normal() * h];
    const [r21, i21, r22, i22] = [normal() * h, normal() * h, normal() * h, normal() * h];
    const y1r = r11 * a + r12 * b + normal() * noise;
    const y1i = i11 * a + i12 * b + normal() * noise;
    const y2r = r21 * a + r22 * b + normal() * noise;
    const y2i = i21 * a + i22 * b + normal() * noise;

    // Matched filter H*·y and Gram matrix H*·H = [[g1, c], [c*, g2]]
    const m1r = r11 * y1r + i11 * y1i + r21 * y2r + i21 * y2i;
    const m1i = r11 * y1i - i11 * y1r + r21 * y2i - i21 * y2r;
    const m2r = r12 * y1r + i12 * y1i + r22 * y2r + i22 * y2i;
    const m2i = r12 * y1i - i12 * y1r + r22 * y2i - i22 * y2r;
    const g1 = r11 * r11 + i11 * i11 + r21 * r21 + i21 * i21;
    const g2 = r12 * r12 + i12 * i12 + r22 * r22 + i22 * i22;
    const cr = r11 * r12 + i11 * i12 + r21 * r22 + i21 * i22;
    const ci = r11 * i12 - i11 * r12 + r21 * i22 - i21 * r22;

    // Both linear detectors solve (Gram + w·I)·x = H*·y. The determinant is positive, so signs are enough.
    for (const [key, w] of [['zf', 0], ['mmse', weight]] as const) {
      const x1 = (g2 + w) * m1r - (cr * m2r - ci * m2i);
      const x2 = (g1 + w) * m2r - (cr * m1r + ci * m1i);
      if (x1 * a <= 0) errors[key]++;
      if (x2 * b <= 0) errors[key]++;
    }

    // ML: smallest |y - H·x|², which is x*·Gram·x - 2·Re(x*·H*y) up to a constant
    let best = Infinity;
    let p = 0;
    let q = 0;
    for (const u of [-h, h]) {
      for (const v of [-h, h]) {
        const cost = 2 * u * v * cr - 2 * (u * m1r + v * m2r);
        if (cost < best) [best, p, q] = [cost, u, v];
      }
    }
    if (p !== a) errors.ml++;
    if (q !== b) errors.ml++;
  }
  return errors;
}

export const bitsPerTrial = (d: Detector) => (d === 'siso' ? 1 : 2);
