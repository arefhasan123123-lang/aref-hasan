export type Surface = HTMLCanvasElement | OffscreenCanvas;

export interface View {
  width: number;
  height: number;
  /** Drawn pixels for each pixel of the layout. */
  ratio: number;
}

/**
 * Gives a canvas its pixels. The browser makes a new surface for every change of width or
 * height, so a canvas gets its size before anything asks for its context, and only then.
 */
export function fit(canvas: Surface, { width, height, ratio }: View) {
  const [across, down] = [width, height].map((side) => Math.max(1, Math.floor(side * ratio))) as [number, number];
  if (canvas.width !== across) canvas.width = across;
  if (canvas.height !== down) canvas.height = down;
}
