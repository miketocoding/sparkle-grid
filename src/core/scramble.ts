// Builds a level's starting layout: every cell covered, no gem in its right
// cell, and exactly as many gems of each color as cells that need it.
//
// It looks like the same picture painted in the wrong colors: each color's
// cells get the gems of another color of similar size. Counts that don't
// match are fixed by growing patches of the short colors into the long ones.

import { colorCounts, neighbours, overHalfColor } from './board.ts';
import { makeRng, shuffle, type Rng } from './rng.ts';
import type { Board } from './types.ts';

export function scramble(board: Board, seed: number): Int16Array {
  const rng = makeRng(seed);
  if (board.palette.length >= 2 && overHalfColor(board) < 0) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const gems = recolor(board, rng);
      if (gems && isValidStart(board, gems)) return gems;
    }
  }
  return shifted(board);
}

/** Every picture cell holds a wrong gem and gem counts match cell counts. */
export function isValidStart(board: Board, gems: Int16Array): boolean {
  const have = board.palette.map(() => 0);
  for (let c = 0; c < board.target.length; c++) {
    const t = board.target[c];
    if (t < 0) {
      if (gems[c] !== -1) return false;
      continue;
    }
    if (gems[c] < 0 || gems[c] === t) return false;
    have[gems[c]]++;
  }
  return colorCounts(board).every((n, i) => n === have[i]);
}

function recolor(board: Board, rng: Rng): Int16Array | null {
  const counts = colorCounts(board);
  const k = counts.length;
  // Pair each color with the next one by size, so most counts nearly match.
  const order = shuffle(rng, counts.map((_, i) => i)).sort((a, b) => counts[b] - counts[a]);
  const swap = new Int16Array(k);
  order.forEach((c, j) => (swap[c] = order[(j + 1) % k]));

  const gems = new Int16Array(board.target.length).fill(-1);
  const have = new Array<number>(k).fill(0);
  for (let c = 0; c < gems.length; c++) {
    if (board.target[c] < 0) continue;
    gems[c] = swap[board.target[c]];
    have[gems[c]]++;
  }

  // Grow short colors into cells of long ones, next to their existing patches.
  for (let guard = 0; guard < board.size * 2; guard++) {
    const short = counts.findIndex((n, i) => have[i] < n);
    if (short < 0) return gems;
    const near: number[] = [];
    const any: number[] = [];
    for (let c = 0; c < gems.length; c++) {
      const g = gems[c];
      if (g < 0 || have[g] <= counts[g] || board.target[c] === short) continue;
      any.push(c);
      if (neighbours(board.w, board.h, c).some((n) => gems[n] === short)) near.push(c);
    }
    const pool = near.length ? near : any;
    if (!pool.length) return null;
    const c = pool[Math.floor(rng() * pool.length)];
    have[gems[c]]--;
    gems[c] = short;
    have[short]++;
  }
  return null;
}

/**
 * Fallback that always works when no color covers more than half the cells:
 * list the cells by needed color, list the gems by color, and shift the gem
 * list by the largest color's count so no gem lands on its own color.
 */
function shifted(board: Board): Int16Array {
  const cells: number[] = [];
  for (let c = 0; c < board.target.length; c++) if (board.target[c] >= 0) cells.push(c);
  cells.sort((a, b) => board.target[a] - board.target[b] || a - b);
  const colors = cells.map((c) => board.target[c]);
  const m = Math.max(...colorCounts(board));
  const gems = new Int16Array(board.target.length).fill(-1);
  cells.forEach((c, i) => (gems[c] = colors[(i + m) % colors.length]));
  return gems;
}
