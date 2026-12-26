import { useId } from 'react';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange(value: number): void;
}

export function Slider({ label, value, min, max, step = 1, unit = '', onChange }: Props) {
  const id = useId();
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id} dir="ltr">{value}{unit}</output>
      <input id={id} type="range" dir="ltr" {...{ min, max, step, value }} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
