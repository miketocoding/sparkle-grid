import type { LevelPicture } from '../core/types.ts';
import { pictureSize } from '../core/board.ts';
import { mix } from '../render/gems.ts';

export type CardStatus = 'done' | 'progress' | 'open' | 'locked';

export interface CardInfo {
  index: number;
  picture: LevelPicture;
  status: CardStatus;
  /** For in-progress cards: which cells hold their right gem. */
  filled?: ArrayLike<boolean | number>;
}

const WHITE: [number, number, number] = [255, 255, 255];

/** Draw a level thumbnail: finished pictures in full color, others as faint outlines. */
export function drawThumb(canvas: HTMLCanvasElement, info: CardInfo, px: number) {
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  const { picture, status, filled } = info;
  const { w, h } = pictureSize(picture);
  const pad = px * 0.08;
  const cs = Math.min((px - pad * 2) / w, (px - pad * 2) / h);
  const ox = (px - cs * w) / 2;
  const oy = (px - cs * h) / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = picture.grid[y][x];
      if (v === null || v === undefined) continue;
      const hex = picture.palette[v];
      const on = status === 'done' || (status === 'progress' && filled?.[y * w + x]);
      ctx.fillStyle =
        status === 'locked' ? 'rgba(201,191,224,0.55)' : on ? hex : mix(hex, WHITE, 0.7, 0.55);
      const r = Math.max(0.5, cs * 0.22);
      ctx.beginPath();
      ctx.roundRect(ox + x * cs + cs * 0.06, oy + y * cs + cs * 0.06, cs * 0.88, cs * 0.88, r);
      ctx.fill();
    }
  if (status === 'locked') {
    // A small padlock.
    const cx = px / 2;
    const cy = px / 2;
    const s = px * 0.14;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, s * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a7aa8';
    ctx.lineWidth = s * 0.28;
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.3, s * 0.5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#8a7aa8';
    ctx.beginPath();
    ctx.roundRect(cx - s * 0.75, cy - s * 0.3, s * 1.5, s * 1.1, s * 0.2);
    ctx.fill();
  }
}
