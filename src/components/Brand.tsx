import { DOT, MARK_PATH } from '../lib/monogram.ts';

/** The AH mark, drawn in the current text colour with its blue dot. */
export const Mark = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 158 100" aria-hidden="true">
    <path d={MARK_PATH} fill="currentColor" fillRule="evenodd" />
    <circle cx={DOT.x} cy={100 - DOT.y} r={DOT.r} className="dot-fill" />
  </svg>
);

export const Wordmark = () => (
  <span className="wordmark" dir="ltr">
    aref<i>.</i>hasan
  </span>
);

/** Keeps Latin product names left-to-right inside Arabic text. */
export const Latin = ({ children }: { children: string }) => <bdi lang="en" dir="ltr">{children}</bdi>;
