import { useCallback, useEffect, useRef, useState } from 'react';
import { useRoute } from '../lib/router.tsx';
import { bitsPerTrial, countErrors, DETECTORS, type Detector } from './ber.ts';
import { Slider } from './Slider.tsx';

const SNR = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
const TRIALS = 60000;
const BATCH = 4000;
const BOX = { w: 640, h: 400, l: 54, r: 92, t: 16, b: 44 };
const x = (db: number) => BOX.l + (db / 20) * (BOX.w - BOX.l - BOX.r);
const y = (rate: number) => BOX.t + (-Math.log10(Math.max(rate, 1e-4)) / 4) * (BOX.h - BOX.t - BOX.b);
const TICKS = ['1', '10⁻¹', '10⁻²', '10⁻³', '10⁻⁴'];
const DASH: Record<Detector, string> = { siso: '', zf: '7 5', mmse: '2 5', ml: '14 4 2 4' };

type Curves = Record<Detector, number[]>;
const blank = (): Curves => ({ siso: [], zf: [], mmse: [], ml: [] });

export default function Mimo() {
  const { lang, t } = useRoute();
  const d = t.demo.mimo;
  const [curves, setCurves] = useState<Curves>(blank);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<Detector>('ml');
  const [db, setDb] = useState(12);
  const job = useRef(0);

  // Works through the SNR points in short batches so the page stays responsive.
  const run = useCallback(() => {
    const id = ++job.current;
    setBusy(true);
    setCurves(blank());
    let point = 0;
    let trials = 0;
    let sum = { siso: 0, zf: 0, mmse: 0, ml: 0 };
    const work = () => {
      if (id !== job.current) return;
      const until = performance.now() + 9;
      do {
        const e = countErrors(SNR[point]!, BATCH);
        for (const k of DETECTORS) sum[k] += e[k];
        trials += BATCH;
      } while (trials < TRIALS && performance.now() < until);
      if (trials >= TRIALS) {
        const totals = sum;
        const used = trials;
        setCurves((c) => {
          const next = { ...c };
          for (const k of DETECTORS) next[k] = [...c[k], totals[k] / (used * bitsPerTrial(k))];
          return next;
        });
        sum = { siso: 0, zf: 0, mmse: 0, ml: 0 };
        trials = 0;
        point++;
      }
      if (point < SNR.length) setTimeout(work, 0);
      else setBusy(false);
    };
    setTimeout(work, 0);
  }, []);

  useEffect(() => {
    const current = job;
    const start = setTimeout(run, 0);
    return () => {
      clearTimeout(start);
      current.current++;
    };
  }, [run]);

  const at = SNR.indexOf(db);
  const format = new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en');
  const reading = (k: Detector) => {
    const rate = curves[k][at];
    if (rate === undefined) return '…';
    return rate === 0 ? d.none : d.oneIn(format.format(Math.round(1 / rate)));
  };
  // End labels keep a minimum distance from each other.
  const labels = DETECTORS.filter((k) => curves[k].length)
    .map((k) => ({ k, y: y(curves[k].at(-1)!) }))
    .sort((a, b) => a.y - b.y);
  labels.forEach((l, i) => {
    if (i) l.y = Math.max(l.y, labels[i - 1]!.y + 20);
  });

  return (
    <div className="mimo">
      <figure>
        <figcaption>{d.title}</figcaption>
        <svg viewBox={`0 0 ${BOX.w} ${BOX.h}`} direction="ltr" role="img" aria-label={`${d.title}. ${DETECTORS.map((k) => `${d.detectors[k]}: ${reading(k)}`).join('. ')}`}>
          {TICKS.map((label, i) => (
            <g key={label} className="grid">
              <line x1={BOX.l} x2={BOX.w - BOX.r} y1={y(10 ** -i)} y2={y(10 ** -i)} />
              <text x={BOX.l - 10} y={y(10 ** -i) + 4} textAnchor="end">{label}</text>
            </g>
          ))}
          {[0, 5, 10, 15, 20].map((v) => <text key={v} className="tick" x={x(v)} y={BOX.h - 22} textAnchor="middle">{v}</text>)}
          <text className="tick" x={(BOX.l + BOX.w - BOX.r) / 2} y={BOX.h - 3} textAnchor="middle">{d.x}</text>
          <line className="cursor" x1={x(db)} x2={x(db)} y1={BOX.t} y2={BOX.h - BOX.b} />
          {[...DETECTORS].sort((a, b) => Number(a === focus) - Number(b === focus)).map((k) => (
            <g key={k} className="series" data-on={k === focus}>
              <polyline points={curves[k].map((v, i) => `${x(SNR[i]!)},${y(v)}`).join(' ')} strokeDasharray={k === focus ? undefined : DASH[k]} />
              {curves[k][at] !== undefined && <circle cx={x(db)} cy={y(curves[k][at])} r={k === focus ? 6 : 4} />}
            </g>
          ))}
          {!busy && labels.map((l) => (
            <text key={l.k} className="name" data-on={l.k === focus} x={BOX.w - BOX.r + 10} y={l.y + 4}>{d.detectors[l.k]}</text>
          ))}
        </svg>
      </figure>
      <div className="demo-side">
        <table>
          <caption className="sr">{d.title}</caption>
          <tbody>
            {DETECTORS.map((k) => (
              <tr key={k} data-on={k === focus}>
                <th scope="row">
                  <button type="button" aria-pressed={k === focus} onClick={() => setFocus(k)} aria-label={`${d.highlight}: ${d.detectors[k]}`}>
                    <bdi dir="ltr">{d.detectors[k]}</bdi>
                  </button>
                </th>
                <td>{reading(k)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Slider label={d.snr} value={db} min={0} max={20} step={2} unit=" dB" onChange={setDb} />
        <button type="button" className="btn btn-line" onClick={run} disabled={busy}>{busy ? d.running : d.run}</button>
        <p className="muted small">{d.trials(format.format(TRIALS))}</p>
      </div>
    </div>
  );
}
