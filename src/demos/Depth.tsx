import { useState } from 'react';
import { DepthImage } from '../components/DepthImage.tsx';
import { projects } from '../data.ts';
import { useRoute } from '../lib/router.tsx';
import { Slider } from './Slider.tsx';

export default function Depth() {
  const { lang, t } = useRoute();
  const d = t.demo.depth;
  const [map, setMap] = useState(false);
  const [angle, setAngle] = useState(0);
  const [strength, setStrength] = useState(160);
  const alt = projects.find((p) => p.slug === 'depth-parallax')!.imageAlt[lang];

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' && e.buttons !== 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    setAngle(Math.round(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)) * 100));
  };

  return (
    <div className="depth-demo">
      <div className="depth-view" onPointerMove={drag} onPointerDown={drag}>
        <DepthImage name="depth" alt={alt} sizes="(max-width: 1023px) 100vw, 60vw" map={map} strength={strength / 100} angle={angle / 100} />
      </div>
      <div className="demo-side">
        <div className="filter" role="group" aria-label={d.view}>
          <button type="button" aria-pressed={!map} onClick={() => setMap(false)}>{d.picture}</button>
          <button type="button" aria-pressed={map} onClick={() => setMap(true)}>{d.map}</button>
        </div>
        <Slider label={d.angle} value={angle} min={-100} max={100} unit="%" onChange={setAngle} />
        <Slider label={d.strength} value={strength} min={0} max={240} step={10} unit="%" onChange={setStrength} />
        <p className="muted">{d.hint}</p>
      </div>
    </div>
  );
}
