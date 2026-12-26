/** The blocking-car plan: same lot and rules as the original (three lanes, two temporary bays). */
import { useEffect, useRef, useState } from 'react';
import { prefersCalm } from '../lib/device.ts';
import { useRoute } from '../lib/router.tsx';

const LANES = [['A1', 'A2', 'A3'], ['B1', 'B2', 'B3'], ['C1', 'C2', 'C3']];
const BAYS = ['T1', 'T2'];
const START: Record<string, string> = { '14': 'A1', '27': 'A2', '31': 'A3', '08': 'B1', '52': 'B2', '46': 'B3', '63': 'C2', '75': 'C3' };

type Lot = Record<string, string>; // car number → spot, or 'OUT'
interface Move {
  car: string;
  to: string;
}

const at = (lot: Lot, spot: string) => Object.keys(lot).find((car) => lot[car] === spot);

/** Cars between this spot and the exit, nearest to the exit first. */
function blockers(lot: Lot, spot: string) {
  const lane = LANES.find((l) => l.includes(spot));
  return lane ? lane.slice(0, lane.indexOf(spot)).map((s) => at(lot, s)).filter((c): c is string => Boolean(c)) : [];
}

function plan(lot: Lot, car: string): Move[] | null {
  const inWay = blockers(lot, lot[car]!);
  const empty = BAYS.filter((b) => !at(lot, b));
  if (inWay.length > empty.length) return null;
  return [...inWay.map((c, i) => ({ car: c, to: empty[i]! })), { car, to: 'OUT' }];
}

// Grid position of every spot, as percentages of the board.
const COLS = [0, 1, 2];
const place = (spot: string) => {
  if (spot === 'OUT') return { left: '50%', top: '112%', opacity: 0 };
  if (spot[0] === 'T') return { left: `${72.5 + (Number(spot[1]) - 1) * 18}%`, top: '77%' };
  const lane = LANES.findIndex((l) => l.includes(spot));
  return { left: `${12 + COLS[lane]! * 18}%`, top: `${77 - (Number(spot[1]) - 1) * 30}%` };
};

export default function Parking() {
  const { t } = useRoute();
  const d = t.demo.parking;
  const [lot, setLot] = useState<Lot>(START);
  const [picked, setPicked] = useState('46');
  const [steps, setSteps] = useState<Move[] | null>(() => plan(START, '46'));
  const [done, setDone] = useState(-1); // -1: not started, otherwise number of finished moves
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = (car: string) => {
    if (done >= 0 && steps && done < steps.length) return;
    setPicked(car);
    setSteps(plan(lot, car));
    setDone(-1);
  };
  const run = () => {
    if (!steps) return;
    const next = (i: number) => {
      setDone(i);
      const move = steps[i];
      if (!move) return;
      setLot((l) => ({ ...l, [move.car]: move.to }));
      timer.current = window.setTimeout(() => next(i + 1), prefersCalm() ? 250 : 950);
    };
    next(0);
  };
  const reset = () => {
    clearTimeout(timer.current);
    setLot(START);
    setPicked('46');
    setSteps(plan(START, '46'));
    setDone(-1);
  };

  const out = lot[picked] === 'OUT';
  const inWay = out ? [] : blockers(lot, lot[picked]!);
  const spots = [...LANES.flat(), ...BAYS];
  const running = done >= 0 && steps !== null && done < steps.length;
  const message = out ? d.done(picked) : inWay.length ? d.blocked(picked, inWay.join(d.and)) : d.free(picked);

  return (
    <div className="parking">
      <div className="lot" dir="ltr">
        {spots.map((s) => <span key={s} className="spot" style={place(s)}>{s}</span>)}
        <span className="exit">{d.exit}</span>
        {Object.entries(lot).map(([car, spot]) => (
          <button
            key={car} type="button" className="car" style={place(spot)} disabled={spot === 'OUT'}
            aria-label={d.car(car, spot)} aria-pressed={car === picked} data-blocking={!running && inWay.includes(car)}
            onClick={() => pick(car)}
          >
            {car}
          </button>
        ))}
      </div>
      <div className="demo-side">
        <p className="muted">{d.hint}</p>
        <p className="readout" aria-live="polite">{message}</p>
        {steps ? (
          <ol className="steps">
            {steps.map((m, i) => (
              <li key={m.car} data-done={done > i}>
                {m.to === 'OUT' ? d.leave(m.car) : d.move(m.car, m.to)}
              </li>
            ))}
          </ol>
        ) : (
          <p>{d.full}</p>
        )}
        <div className="actions">
          <button type="button" className="btn" onClick={run} disabled={!steps || out || running}>{d.run}</button>
          <button type="button" className="btn btn-line" onClick={reset}>{t.demo.reset}</button>
        </div>
      </div>
    </div>
  );
}
