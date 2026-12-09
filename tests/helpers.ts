import { buildBoard } from '../src/core/board.ts';
import type { Board, LevelPicture } from '../src/core/types.ts';

/** Picture from rows of digits ('.' = not part of the picture). */
export function pic(rows: string[]): LevelPicture {
  const max = Math.max(...rows.join('').replace(/\./g, '').split('').map(Number));
  return {
    id: 'test',
    name: 'Test',
    palette: Array.from({ length: max + 1 }, (_, i) => `#${(i * 0x2a2a2a + 0x101010).toString(16).padStart(6, '0')}`),
    grid: rows.map((r) => [...r].map((ch) => (ch === '.' ? null : Number(ch)))),
  };
}

/** A board plus a gem layout, both from digit rows ('_' = empty cell, '.' = not in picture). */
export function setup(targetRows: string[], gemRows: string[]): { board: Board; gems: Int16Array } {
  const board = buildBoard(pic(targetRows));
  const gems = new Int16Array(board.w * board.h).fill(-1);
  gemRows.forEach((r, y) => [...r].forEach((ch, x) => (gems[y * board.w + x] = ch === '.' || ch === '_' ? -1 : Number(ch))));
  return { board, gems };
}

/** Gem layout back to rows, for readable assertions. */
export function rows(board: Board, gems: Int16Array): string[] {
  const out: string[] = [];
  for (let y = 0; y < board.h; y++) {
    let r = '';
    for (let x = 0; x < board.w; x++) {
      const c = y * board.w + x;
      r += board.target[c] < 0 ? '.' : gems[c] < 0 ? '_' : String(gems[c]);
    }
    out.push(r);
  }
  return out;
}
