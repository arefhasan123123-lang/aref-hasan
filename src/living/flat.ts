/** The same network drawn with plain 2D canvas, for browsers and devices without usable WebGL 2. */
import { LINE_WORDS, SPRITE_WORDS } from './batch.ts';
import type { Renderer } from './gl.ts';

export function createFlatRenderer(canvas: HTMLCanvasElement | OffscreenCanvas): Renderer | null {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) return null;
  let ratio = 1;

  /** Unpacks a colour from batch.ts: it was multiplied by its strength, which is also the alpha. */
  const css = (packed: number) => {
    const a = packed >>> 24;
    if (a < 5) return '';
    const channel = (shift: number) => Math.min(255, Math.round((((packed >> shift) & 255) * 255) / a));
    return `rgb(${channel(0)} ${channel(8)} ${channel(16)} / ${(a / 255).toFixed(3)})`;
  };

  return {
    resize(width, height, next) {
      ratio = next;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    },
    draw(batch, world) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ratio, 0, 0, ratio, canvas.width / 2, canvas.height / 2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < batch.lines; i++) {
        const at = i * LINE_WORDS;
        const a = batch.lineInk[at + 6]!, b = batch.lineInk[at + 7]!;
        const colour = css(a >>> 24 > b >>> 24 ? a : b);
        if (!colour) continue;
        ctx.strokeStyle = colour;
        ctx.lineWidth = Math.max(batch.line32[at + 4]!, batch.line32[at + 5]!);
        ctx.beginPath();
        ctx.moveTo(batch.line32[at]!, batch.line32[at + 1]!);
        ctx.lineTo(batch.line32[at + 2]!, batch.line32[at + 3]!);
        ctx.stroke();
      }
      for (let i = 0; i < batch.sprites; i++) {
        const at = i * SPRITE_WORDS;
        const soft = batch.sprite32[at + 3]!;
        const colour = css(batch.spriteInk[at + 4]!);
        if (!colour || (soft === 1 && batch.sprite32[at + 2]! > 60)) continue;
        ctx.fillStyle = colour;
        ctx.globalAlpha = soft === 1 ? 0.3 : 1;
        ctx.beginPath();
        ctx.arc(batch.sprite32[at]!, batch.sprite32[at + 1]!, batch.sprite32[at + 2]! * (soft === 1 ? 0.5 : 1), 0, 6.284);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      void world;
    },
    destroy() {
      canvas.width = canvas.height = 0;
    },
  };
}
