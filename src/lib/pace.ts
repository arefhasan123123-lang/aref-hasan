/**
 * Keeps a drawing loop in step with the device. Fast displays would only cost battery, so
 * frames above roughly 90 a second are skipped. When frames come slowly, `less` gives up
 * some detail; if that does not help, the display itself is slow (battery saver, for
 * example) and `more` brings the detail back.
 */
export function createPace(less: () => boolean, more: () => void) {
  let gap = 10.4;
  let last = 0;
  let warm = 0;
  let sum = 0;
  let frames = 0;
  let tested = 0;
  let settled = false;

  const judge = () => {
    const mean = sum / frames;
    sum = frames = 0;
    if (mean < 25) tested = 0;
    else if (tested && mean > tested * 0.9) {
      more();
      settled = true;
    } else if (less()) tested = mean;
    else {
      gap = 29;
      settled = true;
    }
  };

  return {
    start() {
      last = performance.now();
      warm = 1000; // the first moments of a page are busy and say little about the device
      sum = frames = 0;
    },
    /** Seconds since the last frame, or 0 when this one should be skipped. */
    step(ms: number): number {
      const step = ms - last;
      if (step < gap) return 0;
      last = ms;
      if (warm > 0) warm -= step;
      else if (step < 300 && !settled) {
        sum += step;
        if (++frames > 8 && sum > 1500) judge();
      }
      return Math.min(step, 50) / 1000;
    },
  };
}
