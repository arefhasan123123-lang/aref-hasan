import { useEffect, useRef, type ReactNode } from 'react';
import { DOT, MARK_PATH, OUTLINE_PATH } from '../lib/monogram.ts';
import { useMotion } from '../lib/motion.ts';

/** The AH mark, drawn in the current text colour with its blue dot. */
export const Mark = ({ className, children }: { className?: string; children?: ReactNode }) => (
  <svg className={className} viewBox="0 0 158 100" aria-hidden="true">
    <path d={MARK_PATH} fill="currentColor" fillRule="evenodd" />
    {children}
    <circle cx={DOT.x} cy={100 - DOT.y} r={DOT.r} className="dot-fill" />
  </svg>
);

/** The mark in the header. Every now and then a light runs around its outline. */
export function LiveMark() {
  const line = useRef<SVGPathElement>(null);
  const moving = useMotion();
  useEffect(() => {
    if (!moving) return;
    let run: Animation;
    const again = () => {
      run = line.current!.animate(
        { strokeDashoffset: [10, -100] },
        { delay: 2500 + Math.random() * 9000, duration: 1500 + Math.random() * 1000, easing: 'cubic-bezier(.45, 0, .3, 1)' },
      );
      run.onfinish = again;
    };
    again();
    return () => run.cancel();
  }, [moving]);
  return <Mark><path ref={line} d={OUTLINE_PATH} pathLength={100} className="trace" /></Mark>;
}

export const Wordmark = () => (
  <span className="wordmark" dir="ltr">
    aref<i>.</i>hasan
  </span>
);

/** Keeps Latin product names left-to-right inside Arabic text. */
export const Latin = ({ children }: { children: string }) => <bdi lang="en" dir="ltr">{children}</bdi>;
