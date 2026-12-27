import { setMotion, useMotion } from '../lib/motion.ts';
import { useRoute } from '../lib/router.tsx';

/** Stops and starts everything that moves by itself. The wave in the icon goes flat when motion is off. */
export function MotionSwitch({ labelled = false }: { labelled?: boolean }) {
  const { t } = useRoute();
  const on = useMotion();
  const label = on ? t.stopMotion : t.startMotion;
  return (
    <button
      type="button" className="motion" data-on={on} onClick={() => setMotion(!on)}
      {...(!labelled && { 'aria-label': label, title: label })}
    >
      <svg viewBox="0 0 24 14" width="24" height="14" aria-hidden="true">
        <path d="M-12 7q3-7 6 0t6 0t6 0t6 0t6 0t6 0t6 0" />
      </svg>
      {labelled && <span>{label}</span>}
    </button>
  );
}
