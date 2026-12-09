import type { Rect } from './layout.ts';

/**
 * View onto the picture. z = 1 fits the whole picture in its area. The
 * camera only moves when the player pinches, pans or double-taps (and at the
 * end-of-level reveal), never while gems fly.
 */
export class Camera {
  z = 1;
  cx: number;
  cy: number;
  private anim: { from: [number, number, number]; to: [number, number, number]; t0: number; dur: number } | null = null;

  w: number;
  h: number;
  view: Rect;

  constructor(w: number, h: number, view: Rect) {
    this.w = w;
    this.h = h;
    this.view = view;
    this.cx = w / 2;
    this.cy = h / 2;
  }

  get fit(): number {
    return Math.min(this.view.w / this.w, this.view.h / this.h);
  }

  /** Logical units per cell. */
  get cell(): number {
    return this.fit * this.z;
  }

  get maxZ(): number {
    return Math.max(1, 44 / this.fit);
  }

  get isFit(): boolean {
    return this.z <= 1.001;
  }

  setView(view: Rect) {
    this.view = view;
    this.clamp();
  }

  toScreen(px: number, py: number): { x: number; y: number } {
    const c = this.cell;
    return { x: this.view.x + this.view.w / 2 + (px - this.cx) * c, y: this.view.y + this.view.h / 2 + (py - this.cy) * c };
  }

  toPicture(sx: number, sy: number): { x: number; y: number } {
    const c = this.cell;
    return { x: this.cx + (sx - this.view.x - this.view.w / 2) / c, y: this.cy + (sy - this.view.y - this.view.h / 2) / c };
  }

  /** Cells inside the view (inclusive ranges, clipped to the picture). */
  visibleCells(): { x0: number; y0: number; x1: number; y1: number } {
    const a = this.toPicture(this.view.x, this.view.y);
    const b = this.toPicture(this.view.x + this.view.w, this.view.y + this.view.h);
    return {
      x0: Math.max(0, Math.floor(a.x)),
      y0: Math.max(0, Math.floor(a.y)),
      x1: Math.min(this.w - 1, Math.floor(b.x)),
      y1: Math.min(this.h - 1, Math.floor(b.y)),
    };
  }

  zoomAt(factor: number, sx: number, sy: number) {
    this.anim = null;
    const before = this.toPicture(sx, sy);
    this.z = Math.min(this.maxZ, Math.max(1, this.z * factor));
    const after = this.toPicture(sx, sy);
    this.cx += before.x - after.x;
    this.cy += before.y - after.y;
    this.clamp();
  }

  pan(dx: number, dy: number) {
    this.anim = null;
    this.cx -= dx / this.cell;
    this.cy -= dy / this.cell;
    this.clamp();
  }

  clamp() {
    const c = this.cell;
    const halfW = this.view.w / 2 / c;
    const halfH = this.view.h / 2 / c;
    this.cx = this.w <= halfW * 2 ? this.w / 2 : Math.min(this.w - halfW, Math.max(halfW, this.cx));
    this.cy = this.h <= halfH * 2 ? this.h / 2 : Math.min(this.h - halfH, Math.max(halfH, this.cy));
  }

  /** Zoom to fit, optionally animated. */
  reset(now: number, dur = 280) {
    if (dur <= 0) {
      this.z = 1;
      this.cx = this.w / 2;
      this.cy = this.h / 2;
      this.anim = null;
      return;
    }
    this.anim = { from: [this.z, this.cx, this.cy], to: [1, this.w / 2, this.h / 2], t0: now, dur };
  }

  /** Advance an animation; true while it is running. */
  update(now: number): boolean {
    if (!this.anim) return false;
    const { from, to, t0, dur } = this.anim;
    const t = Math.min(1, (now - t0) / dur);
    const e = 1 - (1 - t) ** 3;
    this.z = from[0] + (to[0] - from[0]) * e;
    this.cx = from[1] + (to[1] - from[1]) * e;
    this.cy = from[2] + (to[2] - from[2]) * e;
    if (t >= 1) this.anim = null;
    return true;
  }
}
