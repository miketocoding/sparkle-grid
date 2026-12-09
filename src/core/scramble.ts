// Builds a level's starting layout: every cell covered, no gem in its right
// cell, and exactly as many gems of each color as cells that need it.
//
// The picture's areas are cut into connected chunks of up to TRAY_SIZE cells
// and linked in loops of equal-size chunks: each chunk holds the gems the
// next chunk needs. Playing a loop means parking one chunk, then every drop
// fills a whole chunk exactly, so moves stay big and few single gems are left
// over. The only single-gem moves left are the picture's own one-cell details.

import { colorCounts, neighbours, overHalfColor, spread } from './board.ts';
import { TRAY_SIZE } from './constants.ts';
import { makeRng, shuffle, type Rng } from './rng.ts';
import type { Board } from './types.ts';

export function scramble(board: Board, seed: number): Int16Array {
  const rng = makeRng(seed);
  if (board.palette.length >= 2 && overHalfColor(board) < 0) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const gems = chunked(board, rng);
      if (gems && isValidStart(board, gems)) return gems;
    }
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

interface Piece {
  color: number;
  cells: number[];
}

/** Connected pieces of the given cells (8 directions), all one color. */
function pieces(board: Board, cells: number[], color: number): Piece[] {
  const left = new Set(cells);
  const out: Piece[] = [];
  for (const c of cells) {
    if (!left.has(c)) continue;
    const part = spread(board, c, (n) => left.has(n));
    part.forEach((n) => left.delete(n));
    out.push({ color, cells: part });
  }
  return out;
}

/**
 * Cut a connected chunk of `m` cells from one end of a piece; the rest
 * becomes new pieces. Tries a few ends and keeps the cut that leaves the
 * fewest stray bits (pieces smaller than MIN) behind.
 */
function carve(board: Board, piece: Piece, m: number, rng: Rng): { chunk: number[]; rest: Piece[] } {
  const inPiece = new Set(piece.cells);
  let best: { chunk: number[]; rest: Piece[] } | null = null;
  let bestBad = Infinity;
  for (let t = 0; t < 6 && bestBad > 0; t++) {
    const probe = spread(board, piece.cells[Math.floor(rng() * piece.cells.length)], (n) => inPiece.has(n));
    const order = spread(board, probe[probe.length - 1], (n) => inPiece.has(n));
    const rest = pieces(board, order.slice(m), piece.color);
    const bad = rest.filter((r) => r.cells.length < MIN).length * 10 + rest.length - 1;
    if (bad < bestBad) {
      bestBad = bad;
      best = { chunk: order.slice(0, m), rest };
    }
  }
  return best!;
}

/** Most gems in one chunk: what one park can hold, kept a little under the tray size. */
const MAX = Math.min(15, TRAY_SIZE);
/** Leftover bits of an area at least this big are fine; smaller ones are avoided. */
const MIN = 6;

/**
 * Swapped pairs: repeatedly take the two colors with the most cells left,
 * carve the same number of cells from an area of each, and put each chunk's
 * gems in the other. Sizes always match, so every drop fills a space exactly.
 * Taking from the two biggest colors keeps any color from being left over at
 * the end (given no color covers more than half the picture).
 */
function chunked(board: Board, rng: Rng): Int16Array | null {
  let pool: Piece[] = [];
  for (let color = 0; color < board.palette.length; color++) {
    const cells: number[] = [];
    for (let c = 0; c < board.target.length; c++) if (board.target[c] === color) cells.push(c);
    pool.push(...pieces(board, cells, color));
  }
  const left = colorCounts(board).slice();
  const gems = new Int16Array(board.target.length).fill(-1);
  const take = (p: Piece, m: number, cut = carve(board, p, m, rng)): number[] => {
    pool = pool.filter((q) => q !== p);
    pool.push(...cut.rest);
    left[p.color] -= m;
    return cut.chunk;
  };
  // Smallest area of a color, so small areas are used up whole.
  const smallest = (color: number) => {
    // Random tie-break drawn up front: a random sort comparator would make
    // the layout depend on the browser's sort algorithm.
    const ps = pool.filter((p) => p.color === color).map((p) => ({ p, r: rng() }));
    ps.sort((x, y) => x.p.cells.length - y.p.cells.length || x.r - y.r);
    return ps[0].p;
  };
  /** How many of these cells already sit next to gems of `color`. */
  const touches = (cells: number[], color: number) => {
    let n = 0;
    for (const c of cells) if (neighbours(board.w, board.h, c, true).some((x) => gems[x] === color)) n++;
    return n;
  };
  const tidy = (r: number) => (r === 0 || r >= MIN ? 2 : r >= 3 ? 1 : 0);
  const order = () => left.map((n, c) => [n + rng() * 0.5, c]).filter(([n]) => n >= 1).sort((x, y) => y[0] - x[0]).map(([, c]) => c);

  // Pairs use cells two at a time, so an odd total needs one three-way swap
  // first, of an odd size: A's chunk holds B's gems, B's holds C's, C's holds A's.
  const total0 = left.reduce((x, y) => x + y, 0);
  if (total0 % 2 === 1) {
    const colors = order();
    if (colors.length < 3) return null;
    const trio = colors.slice(0, 3).map(smallest);
    const fourth = Math.max(0, ...left.filter((_, c) => !colors.slice(0, 3).includes(c)));
    const cap = Math.min(MAX, ...trio.map((p) => p.cells.length), total0 - 2 * left[colors[0]], Math.floor((total0 - 2 * fourth) / 3));
    let m = 1;
    let best = -1;
    for (let size = cap; size >= 1; size -= 1) {
      if (size % 2 === 0) continue;
      const score = trio.reduce((t, p) => t + tidy(p.cells.length - size), 0) * 100 + size;
      if (score > best) {
        best = score;
        m = size;
      }
    }
    const ks = trio.map((p) => take(p, m));
    ks.forEach((k, i) => {
      for (const c of k) gems[c] = trio[(i + 1) % 3].color;
    });
  }

  for (let guard = 0; pool.length; guard++) {
    if (guard > board.size) return null;
    const colors = order();
    if (colors.length < 2) return null;
    const a = smallest(colors[0]);
    const total = left.reduce((x, y) => x + y, 0);
    // Partner: any color that keeps the balance; prefer one whose gems don't
    // already touch either area, so chunks don't merge into one giant group.
    let pick: { b: Piece; m: number; score: number; ca: ReturnType<typeof carve>; cb: ReturnType<typeof carve> } | null = null;
    for (const y of colors.slice(1)) {
      const b = smallest(y);
      const sa = a.cells.length;
      const sb = b.cells.length;
      // Never let another color end up with more than half of what is left.
      const others = Math.max(0, ...left.filter((_, c) => c !== a.color && c !== y));
      const cap = Math.floor((total - 2 * others) / 2);
      if (cap < 1) continue;
      if (left[a.color] - 1 > (total - 2) / 2 && y !== colors[1]) continue;
      // The biggest size that leaves no tiny scraps behind.
      let m = 1;
      let best = -1;
      for (let size = Math.min(sa, sb, MAX, cap); size >= 1; size--) {
        const sc = (tidy(sa - size) + tidy(sb - size)) * 100 + size;
        if (sc > best) {
          best = sc;
          m = size;
        }
      }
      // Still balanced after taking m from both?
      const after = total - 2 * m;
      if (left.some((n, c) => (c === a.color || c === y ? n - m : n) > after / 2)) continue;
      // Try the actual cuts: chunks whose gems would touch the same color merge
      // into one big group when lifted, which breaks the exact fits.
      const ca = carve(board, a, m, rng);
      const cb = carve(board, b, m, rng);
      const touch = touches(ca.chunk, y) + touches(cb.chunk, a.color);
      const score = best - touch * 1000 - colors.indexOf(y) * 5;
      if (!pick || score > pick.score) pick = { b, m, score, ca, cb };
    }
    if (!pick) return null;
    const { b, m } = pick;
    const ka = take(a, m, pick.ca);
    const kb = take(b, m, pick.cb);
    for (const c of ka) gems[c] = b.color;
    for (const c of kb) gems[c] = a.color;
  }
  return gems;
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
