// Turns pointer input on the canvas into taps, pinch-zoom, pan and wheel zoom.
// A tap fires on release, and only if the finger did not pan or pinch.

import type { GameView } from '../render/view.ts';

const SLOP = 8; // CSS px a finger may wander and still count as a tap

interface Down {
  x: number;
  y: number;
  sx: number;
  sy: number;
}

export class PointerInput {
  private canvas: HTMLCanvasElement;
  private view: GameView;
  private onTap: (x: number, y: number) => void;
  private downs = new Map<number, Down>();
  private gesture = false; // this touch sequence panned or pinched: no tap
  private pinch: { dist: number; mx: number; my: number } | null = null;

  constructor(canvas: HTMLCanvasElement, view: GameView, onTap: (x: number, y: number) => void) {
    this.canvas = canvas;
    this.view = view;
    this.onTap = onTap;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e, true));
    canvas.addEventListener('pointercancel', (e) => this.up(e, false));
    canvas.addEventListener('pointerleave', () => (canvas.style.cursor = ''));
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Client px → logical stage units. */
  private toLogical(e: { clientX: number; clientY: number }): { x: number; y: number; k: number } {
    const r = this.canvas.getBoundingClientRect();
    const k = r.width / this.canvas.offsetWidth || 1; // CSS px per logical unit
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, k };
  }

  private down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.canvas.setPointerCapture?.(e.pointerId);
    const p = this.toLogical(e);
    if (this.downs.size === 0) this.gesture = false;
    this.downs.set(e.pointerId, { x: p.x, y: p.y, sx: e.clientX, sy: e.clientY });
    if (this.downs.size === 2) {
      this.gesture = true;
      this.pinch = this.pinchInfo();
    }
  }

  private pinchInfo() {
    const [a, b] = [...this.downs.values()];
    return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }

  private move(e: PointerEvent) {
    const p = this.toLogical(e);
    const d = this.downs.get(e.pointerId);
    if (!d) {
      if (e.pointerType === 'mouse') this.hover(p.x, p.y);
      return;
    }
    if (this.downs.size >= 2 && this.pinch) {
      d.x = p.x;
      d.y = p.y;
      const now = this.pinchInfo();
      const cam = this.view.camera;
      cam.zoomAt(now.dist / this.pinch.dist, now.mx, now.my);
      cam.pan(now.mx - this.pinch.mx, now.my - this.pinch.my);
      this.pinch = now;
      this.view.request();
      return;
    }
    const moved = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
    if (!this.gesture && moved > SLOP && this.view.inPicture(d.x, d.y) && !this.view.camera.isFit) this.gesture = true;
    if (this.gesture) {
      this.view.camera.pan(p.x - d.x, p.y - d.y);
      this.view.request();
    }
    d.x = p.x;
    d.y = p.y;
  }

  private up(e: PointerEvent, ok: boolean) {
    const d = this.downs.get(e.pointerId);
    if (!d) return;
    this.downs.delete(e.pointerId);
    if (this.downs.size < 2) this.pinch = null;
    if (this.downs.size === 0 && ok && !this.gesture) {
      // A long drag outside the picture is not a tap either.
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > SLOP * 3) return;
      const p = this.toLogical(e);
      this.onTap(p.x, p.y);
    }
  }

  private wheel(e: WheelEvent) {
    const p = this.toLogical(e);
    if (!this.view.inPicture(p.x, p.y)) return;
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    this.view.camera.zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0025)), p.x, p.y);
    this.view.request();
  }

  private hover(x: number, y: number) {
    const hit = this.view.hitCell(x, y) >= 0 || this.view.hitTray(x, y) >= 0;
    this.canvas.style.cursor = hit ? 'pointer' : '';
  }
}
