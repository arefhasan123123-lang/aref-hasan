/** Proximity voice: each student's volume falls with their distance from you. */
import { useEffect, useRef, useState } from 'react';
import { prefersCalm } from '../lib/device.ts';
import { useRoute } from '../lib/router.tsx';

const W = 900;
const H = 520;
const REACH = 190;
const START = { x: 330, y: 280 };
const BUILDINGS = [
  [60, 50, 330, 80], [600, 40, 180, 130], [40, 320, 130, 130], [690, 350, 170, 110], [330, 420, 190, 60],
] as const;
const STUDENTS = [[250, 210], [395, 190], [520, 290], [640, 235], [235, 385], [595, 440], [470, 95], [815, 255]] as const;

const inside = (x: number, y: number) =>
  BUILDINGS.some(([bx, by, w, h]) => x > bx - 16 && x < bx + w + 16 && y > by - 16 && y < by + h + 16);

export default function Campus() {
  const { t } = useRoute();
  const d = t.demo.campus;
  const svg = useRef<SVGSVGElement>(null);
  const goal = useRef(START);
  const [me, setMe] = useState(START);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      setMe((p) => {
        const dx = goal.current.x - p.x;
        const dy = goal.current.y - p.y;
        const far = Math.hypot(dx, dy);
        if (far < 0.5) return p;
        const k = prefersCalm() ? 1 : Math.min(1, 7 / far, 1);
        const step = { x: p.x + dx * k, y: p.y + dy * k };
        // Walls: slide along whichever axis is still free.
        if (!inside(step.x, step.y)) return step;
        if (!inside(step.x, p.y)) return { x: step.x, y: p.y };
        if (!inside(p.x, step.y)) return { x: p.x, y: step.y };
        return p;
      });
      frame = requestAnimationFrame(tick);
    };
    const watcher = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      if (e!.isIntersecting) frame = requestAnimationFrame(tick);
    });
    watcher.observe(svg.current!);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const aim = (x: number, y: number) => {
    goal.current = { x: Math.max(18, Math.min(W - 18, x)), y: Math.max(18, Math.min(H - 18, y)) };
  };
  const toPlan = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    aim(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!move) return;
    e.preventDefault();
    aim(me.x + move[0]! * 46, me.y + move[1]! * 46);
  };

  const heard = STUDENTS.map(([x, y]) => Math.max(0, 1 - Math.hypot(x - me.x, y - me.y) / REACH));
  const count = heard.filter((v) => v > 0).length;

  return (
    <>
      <svg
        ref={svg} className="plan" viewBox={`0 0 ${W} ${H}`} role="application" aria-label={d.label} tabIndex={0}
        onKeyDown={onKey}
        onPointerDown={toPlan}
        onPointerMove={(e) => e.buttons === 1 && e.pointerType !== 'touch' && toPlan(e)}
      >
        {BUILDINGS.map(([x, y, w, h]) => <rect key={x} className="building" x={x} y={y} width={w} height={h} rx="4" />)}
        <circle className="reach" cx={me.x} cy={me.y} r={REACH} />
        <circle className="reach" cx={me.x} cy={me.y} r={REACH * 0.62} />
        <circle className="reach" cx={me.x} cy={me.y} r={REACH * 0.3} />
        {STUDENTS.map(([x, y], i) => {
          const v = heard[i]!;
          return (
            <g key={x} transform={`translate(${x} ${y})`} className="student" data-heard={v > 0}>
              {v > 0 && <line x1={0} y1={0} x2={me.x - x} y2={me.y - y} strokeOpacity={v * 0.8} />}
              <circle r="9" />
              {v > 0 && <rect x="-18" y="-24" width="36" height="5" rx="2.5" className="meter" />}
              {v > 0 && <rect x="-18" y="-24" width={36 * v} height="5" rx="2.5" className="meter-on" />}
            </g>
          );
        })}
        <circle className="dot-fill" cx={me.x} cy={me.y} r="13" />
        <text x={me.x} y={me.y + 34} textAnchor="middle">{d.you}</text>
      </svg>
      <div className="demo-bar">
        <p className="readout" aria-live="polite">{d.hear(count, STUDENTS.length)}</p>
        <p className="muted">{d.hint}</p>
      </div>
    </>
  );
}
