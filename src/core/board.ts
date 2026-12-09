import type { Board, LevelPicture } from './types.ts';

export function pictureSize(pic: LevelPicture): { w: number; h: number } {
  return { w: Math.max(...pic.grid.map((r) => r.length)), h: pic.grid.length };
}

export function buildBoard(pic: LevelPicture): Board {
  const { w, h } = pictureSize(pic);
  const target = new Int16Array(w * h).fill(-1);
  let size = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = pic.grid[y][x];
      if (v === null || v === undefined) continue;
      if (v < 0 || v >= pic.palette.length) throw new Error(`Bad palette index ${v} at ${x},${y}`);
      target[y * w + x] = v;
      size++;
    }
  }
  return { w, h, palette: pic.palette, target, size };
}

/**
 * Neighbours of a cell that lie inside the grid: up, left, right, down, and
 * with `diagonal` also the four corners (listed after the sides).
 */
export function neighbours(w: number, h: number, c: number, diagonal = false): number[] {
  const x = c % w;
  const y = (c - x) / w;
  const out: number[] = [];
  if (y > 0) out.push(c - w);
  if (x > 0) out.push(c - 1);
  if (x < w - 1) out.push(c + 1);
  if (y < h - 1) out.push(c + w);
  if (diagonal) {
    if (y > 0 && x > 0) out.push(c - w - 1);
    if (y > 0 && x < w - 1) out.push(c - w + 1);
    if (y < h - 1 && x > 0) out.push(c + w - 1);
    if (y < h - 1 && x < w - 1) out.push(c + w + 1);
  }
  return out;
}

/**
 * Breadth-first walk from `start` over cells that pass `ok`, nearest first.
 * Cells connect in all eight directions, diagonals included.
 * This is the "start where the player tapped and move down the line" order.
 */
export function spread(board: Board, start: number, ok: (c: number) => boolean): number[] {
  if (!ok(start)) return [];
  const seen = new Uint8Array(board.w * board.h);
  seen[start] = 1;
  const out = [start];
  for (let i = 0; i < out.length; i++) {
    for (const n of neighbours(board.w, board.h, out[i], true)) {
      if (!seen[n] && ok(n)) {
        seen[n] = 1;
        out.push(n);
      }
    }
  }
  return out;
}

/** How many cells each color covers. */
export function colorCounts(board: Board): number[] {
  const counts = board.palette.map(() => 0);
  for (const t of board.target) if (t >= 0) counts[t]++;
  return counts;
}

/**
 * Every gem can only start in a wrong cell if no color covers more than half
 * the picture. Returns the offending color, or -1 if the picture is fine.
 */
export function overHalfColor(board: Board): number {
  const counts = colorCounts(board);
  return counts.findIndex((n) => n * 2 > board.size);
}
