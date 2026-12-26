import { useEffect, useRef, useState } from 'react';
import { useRoute } from '../lib/router.tsx';
import { advance, start, type State } from './network.ts';
import { Slider } from './Slider.tsx';

const LAST = 30;
const count = (nodes: State[], s: State) => nodes.filter((n) => n === s).length;

export default function Virus() {
  const { t } = useRoute();
  const d = t.demo.virus;
  const [size, setSize] = useState(16);
  const [protection, setProtection] = useState(20);
  const [infection, setInfection] = useState(45);
  const [detection, setDetection] = useState(12);
  const [recovery, setRecovery] = useState(35);
  const [history, setHistory] = useState<State[][]>(() => [start(16, 20)]);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const nodes = history.at(-1)!;
  const time = history.length - 1;
  const over = time >= LAST || (time > 0 && count(nodes, 1) === 0 && (count(nodes, 3) === 0 || recovery === 0));
  const running = playing && !over;

  const step = () => setHistory((h) => (h.length > LAST ? h : [...h, advance(h.at(-1)!, { infection, detection, recovery })]));
  const reset = (n = size, p = protection) => {
    setPlaying(false);
    setHistory([start(n, p)]);
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(
      () => setHistory((h) => (h.length > LAST ? h : [...h, advance(h.at(-1)!, { infection, detection, recovery })])),
      550,
    );
    return () => clearInterval(id);
  }, [running, infection, detection, recovery]);

  // Pause when scrolled away.
  useEffect(() => {
    const watcher = new IntersectionObserver(([e]) => !e!.isIntersecting && setPlaying(false));
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);

  const spot = (i: number) => {
    const a = (i / nodes.length) * 2 * Math.PI - Math.PI / 2;
    return { x: 200 + 158 * Math.cos(a), y: 200 + 158 * Math.sin(a) };
  };
  const r = nodes.length > 22 ? 11 : 14;
  const infected = history.map((h) => count(h, 1));
  const line = infected.map((v, i) => `${(i / LAST) * 300},${58 - (v / nodes.length) * 54}`).join(' ');

  return (
    <div className="virus" ref={box}>
      <svg className="net" viewBox="0 0 400 400" role="img" aria-label={`${d.diagram}. ${d.states.map((s, i) => `${s}: ${count(nodes, i as State)}`).join(', ')}`}>
        {nodes.map((s, i) => {
          const a = spot(i);
          const b = spot((i + 1) % nodes.length);
          const hot = s === 1 || nodes[(i + 1) % nodes.length] === 1;
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-hot={hot} />;
        })}
        {nodes.map((s, i) => <Node key={i} state={s} r={r} {...spot(i)} />)}
        <text x="200" y="196" textAnchor="middle" className="net-time">{time}</text>
        <text x="200" y="222" textAnchor="middle" className="net-label">{d.time}</text>
      </svg>
      <div className="demo-side">
        <ul className="states">
          {d.states.map((label, i) => (
            <li key={label}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><Node state={i as State} r={8} x={12} y={12} /></svg>
              {label}
              <b>{count(nodes, i as State)}</b>
            </li>
          ))}
        </ul>
        <figure className="spark">
          <figcaption>{d.chart}</figcaption>
          <svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true">
            <line x1="0" x2="300" y1="59" y2="59" />
            <polyline points={line} />
          </svg>
        </figure>
        <div className="actions">
          <button type="button" className="btn" onClick={() => (over ? reset() : setPlaying(!playing))}>
            {over ? t.demo.reset : running ? t.demo.pause : t.demo.play}
          </button>
          <button type="button" className="btn btn-line" onClick={step} disabled={over || running}>{t.demo.step}</button>
        </div>
        <div className="sliders">
          <Slider label={d.size} value={size} min={5} max={30} onChange={(v) => { setSize(v); reset(v); }} />
          <Slider label={d.protection} value={protection} min={0} max={80} step={5} unit="%" onChange={(v) => { setProtection(v); reset(size, v); }} />
          <Slider label={d.infection} value={infection} min={0} max={100} step={5} unit="%" onChange={setInfection} />
          <Slider label={d.detection} value={detection} min={0} max={100} step={2} unit="%" onChange={setDetection} />
          <Slider label={d.recovery} value={recovery} min={0} max={100} step={5} unit="%" onChange={setRecovery} />
        </div>
      </div>
    </div>
  );
}

/** Each state has its own shape, so colour is never the only cue. */
function Node({ state, r, x, y }: { state: State; r: number; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} className="node" data-state={state}>
      <circle r={r} />
      {state === 2 && <circle r={r * 0.45} className="core" />}
      {state === 3 && <path d={`M${-r * 0.5} ${-r * 0.5}L${r * 0.5} ${r * 0.5}M${r * 0.5} ${-r * 0.5}L${-r * 0.5} ${r * 0.5}`} />}
      {state === 4 && <path d={`M${-r * 0.5} 0L${-r * 0.1} ${r * 0.4}L${r * 0.5} ${-r * 0.4}`} />}
    </g>
  );
}
