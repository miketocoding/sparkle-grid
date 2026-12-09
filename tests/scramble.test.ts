import { describe, expect, it } from 'vitest';
import { buildBoard, overHalfColor } from '../src/core/board.ts';
import { isValidStart, scramble } from '../src/core/scramble.ts';
import { getLevel, LEVELS } from '../src/levels/catalog.ts';
import { pic } from './helpers.ts';

describe('scramble', () => {
  it.each(LEVELS.map((l, i) => [l.picture.id, i] as const))('%s: every cell covered, no gem in its right cell, counts match', (_id, i) => {
    const { board, start } = getLevel(i);
    expect(isValidStart(board, start)).toBe(true);
  });

  it('is the same for the same seed', () => {
    const board = buildBoard(LEVELS[2].picture);
    expect(Array.from(scramble(board, 5))).toEqual(Array.from(scramble(board, 5)));
  });

  it('keeps most gems in patches (looks like the picture, recolored)', () => {
    const { board, start } = getLevel(7); // the cat
    let same = 0;
    let pairs = 0;
    for (let c = 0; c < start.length; c++) {
      if (start[c] < 0 || c % board.w === board.w - 1 || start[c + 1] < 0) continue;
      pairs++;
      if (start[c] === start[c + 1]) same++;
    }
    expect(same / pairs).toBeGreaterThan(0.6);
  });

  it('works for a two-color picture', () => {
    const board = buildBoard(pic(['0011', '0011']));
    expect(isValidStart(board, scramble(board, 1))).toBe(true);
  });
});

describe('pictures', () => {
  it.each(LEVELS.map((l) => [l.picture.id, l.picture] as const))('%s: no color covers more than half the picture', (_id, picture) => {
    expect(overHalfColor(buildBoard(picture))).toBe(-1);
  });

  it('no picture repeats', () => {
    const ids = LEVELS.map((l) => l.picture.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
