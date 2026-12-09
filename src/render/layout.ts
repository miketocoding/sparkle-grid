// One portrait layout in logical units, 390 wide. The whole stage is scaled
// uniformly to fit the screen; only the picture area absorbs extra height.

import { TRAY_SIZE } from '../core/constants.ts';

export const W = 390;
/** Shortest stage height the layout is designed for. */
const MIN_H = 640;
/** Tray slots per row. */
export const TRAY_COLS = 10;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  /** CSS px per logical unit. */
  s: number;
  /** Logical stage height. */
  H: number;
  topbar: Rect;
  picture: Rect;
  label: Rect;
  tray: Rect;
  /** Size of one tray slot. */
  slot: number;
}

export function computeScale(availW: number, availH: number): { s: number; H: number } {
  const s = Math.min(availW / W, availH / MIN_H);
  return { s, H: availH / s };
}

export function computeLayout(availW: number, availH: number): Layout {
  const { s, H } = computeScale(availW, availH);
  const rowsN = Math.ceil(TRAY_SIZE / TRAY_COLS);
  const slot = Math.floor((W - 28) / TRAY_COLS);
  const trayW = slot * TRAY_COLS + 12;
  const trayH = slot * rowsN + 12;
  const tray = { x: (W - trayW) / 2, y: H - 12 - trayH, w: trayW, h: trayH };
  const label = { x: tray.x, y: tray.y - 30, w: trayW, h: 26 };
  const topbar = { x: 0, y: 0, w: W, h: 56 };
  const picture = { x: 10, y: topbar.h + 4, w: W - 20, h: label.y - 6 - (topbar.h + 4) };
  return { s, H, topbar, picture, label, tray, slot };
}

export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}
