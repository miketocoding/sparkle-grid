import { onThemeChange, theme } from './theme.ts';

// Round glossy beads and colored cell squares, drawn in code and cached as
// small sprites per color and size.

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(hex: string, to: [number, number, number], t: number, alpha = 1): string {
  const [r, g, b] = hexToRgb(hex);
  const m = (a: number, z: number) => Math.round(a + (z - a) * t);
  return `rgba(${m(r, to[0])},${m(g, to[1])},${m(b, to[2])},${alpha})`;
}

export const WHITE: [number, number, number] = [255, 255, 255];
export const INK: [number, number, number] = [40, 24, 60];
// Cell colors lean a little toward the panel color, to keep contrast gentle.
const panel = () => theme().panel;

/** Bead diameter as a share of the cell. The cell's color shows around it. */
export const BEAD = 0.7;

/** A glossy round bead of diameter `d` centered at cx, cy. */
export function drawBead(ctx: CanvasRenderingContext2D, color: string, cx: number, cy: number, d: number) {
  const r = d / 2;
  if (d < 6) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Contact shadow.
  const th = theme();
  ctx.fillStyle = `rgba(${th.shadow},${th.name === 'night' ? 0.3 : 0.16})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.12, r, r * 0.98, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: lit from the top left.
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  g.addColorStop(0, mix(color, WHITE, 0.35 * th.shine));
  g.addColorStop(0.55, color);
  g.addColorStop(1, mix(color, INK, 0.22));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  if (d >= 12) {
    ctx.strokeStyle = mix(color, INK, 0.3, 0.4);
    ctx.lineWidth = Math.max(0.8, d * 0.04);
    ctx.stroke();
  }
  // Specular highlight.
  ctx.fillStyle = `rgba(255,255,255,${0.55 * th.shine})`;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.32, cy - r * 0.38, r * 0.3, r * 0.17, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

/** The colored square of a cell: the color a gem must have to belong here. */
export function drawCellSquare(ctx: CanvasRenderingContext2D, color: string, cx: number, cy: number, s: number) {
  const inset = s * 0.025;
  ctx.fillStyle = mix(color, panel(), 0.14);
  ctx.beginPath();
  ctx.roundRect(cx - s / 2 + inset, cy - s / 2 + inset, s - inset * 2, s - inset * 2, s * 0.16);
  ctx.fill();
  if (s >= 10) {
    // A soft edge, so pale cells still show against the pale panel.
    ctx.strokeStyle = mix(color, INK, 0.14, 0.55);
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.stroke();
  }
}

/**
 * A whole empty cell of size `s`: a pale wash of the color it needs, with a
 * hollow ring where the bead belongs. Clearly not a bead, still readable.
 */
export function drawEmptyCell(ctx: CanvasRenderingContext2D, color: string, cx: number, cy: number, s: number) {
  const inset = s * 0.025;
  ctx.fillStyle = mix(color, panel(), 0.62);
  ctx.beginPath();
  ctx.roundRect(cx - s / 2 + inset, cy - s / 2 + inset, s - inset * 2, s - inset * 2, s * 0.16);
  ctx.fill();
  if (s >= 10) {
    ctx.strokeStyle = mix(color, panel(), 0.3, 0.7);
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.stroke();
  }
  // The hole: a ring in the cell's full color around a slightly recessed center.
  const r = s * BEAD * 0.42;
  ctx.fillStyle = mix(color, panel(), 0.78);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = mix(color, INK, 0.08, 0.9);
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.stroke();
}

/** A four-point twinkle. */
export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// ---- sprite cache ----------------------------------------------------------

const LADDER = [4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192];
const cache = new Map<string, HTMLCanvasElement>();
// Sprites bake in theme colors; start over when it changes.
onThemeChange(() => cache.clear());

function ladder(px: number): number {
  for (const s of LADDER) if (s >= px) return s;
  return Math.ceil(px / 32) * 32;
}

export type SpriteKind = 'bead' | 'cell' | 'empty';

/**
 * A square sprite about `px` device pixels wide. Sizes snap up to a ladder
 * and are scaled down on draw, so pinch-zooming does not fill the cache.
 * 'bead' fills the sprite; 'cell' and 'empty' are full cells.
 */
export function sprite(kind: SpriteKind, color: string, px: number): HTMLCanvasElement {
  const s = ladder(Math.max(4, px));
  const key = `${kind}|${color}|${s}`;
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = s;
    const ctx = c.getContext('2d')!;
    if (kind === 'bead') drawBead(ctx, color, s / 2, s / 2, s * 0.94);
    else if (kind === 'cell') drawCellSquare(ctx, color, s / 2, s / 2, s);
    else drawEmptyCell(ctx, color, s / 2, s / 2, s);
    if (cache.size > 1500) cache.clear();
    cache.set(key, c);
  }
  return c;
}
