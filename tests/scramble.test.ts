import { describe, expect, it } from 'vitest';
import { buildBoard, overHalfColor, spread } from '../src/core/board.ts';
import { MAX_H, MAX_W } from '../src/core/constants.ts';
import { isValidStart, scramble } from '../src/core/scramble.ts';
import { getLevel, LEVELS } from '../src/levels/catalog.ts';
import { pic } from './helpers.ts';

describe('scramble', () => {
  it.each(LEVELS.map((l, i) => [l.picture.id, i] as const))('%s: every cell covered, no gem in its right cell, counts match', (_id, i) => {
    const { board, start } = getLevel(i);
    expect(isValidStart(board, start)).toBe(true);
  });

  it('gives every level the same layout on every JavaScript engine', () => {
    // If this changes, the scramble or a seed changed: re-pick seeds
    // (fewest one-gem moves) and bump GENERATOR_VERSION.
    const hash = (a: Int16Array) => {
      let x = 2166136261;
      for (const v of a) x = Math.imul(x ^ (v + 1), 16777619) >>> 0;
      return x;
    };
    expect(Object.fromEntries(LEVELS.map((l, i) => [l.picture.id, hash(getLevel(i).start)]))).toEqual(LAYOUTS);
  });

  it('is the same for the same seed', () => {
    const board = buildBoard(LEVELS[2].picture);
    expect(Array.from(scramble(board, 5))).toEqual(Array.from(scramble(board, 5)));
  });

  it('keeps most gems in patches (looks like the picture, recolored)', () => {
    const { board, start } = getLevel(LEVELS.findIndex((l) => l.picture.id === 'cat'));
    let same = 0;
    let pairs = 0;
    for (let c = 0; c < start.length; c++) {
      if (start[c] < 0 || c % board.w === board.w - 1 || start[c + 1] < 0) continue;
      pairs++;
      if (start[c] === start[c + 1]) same++;
    }
    expect(same / pairs).toBeGreaterThan(0.5);
  });

  it.each(LEVELS.map((l, i) => [l.picture.id, i] as const))('%s: few lone gems at the start', (_id, i) => {
    // Lone gems mean one-gem moves, which players found tedious.
    const { board, start } = getLevel(i);
    const seen = new Set<number>();
    let lone = 0;
    for (let c = 0; c < start.length; c++) {
      if (start[c] < 0 || seen.has(c)) continue;
      const group = spread(board, c, (n) => start[n] === start[c]);
      group.forEach((n) => seen.add(n));
      if (group.length === 1) lone++;
    }
    expect(lone).toBeLessThanOrEqual(4);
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

  it.each(LEVELS.map((l) => [l.picture.id, l.picture] as const))('%s: fits the size cap', (_id, picture) => {
    expect(picture.grid.length).toBeLessThanOrEqual(MAX_H);
    for (const row of picture.grid) expect(row.length).toBeLessThanOrEqual(MAX_W);
  });

  it('no picture repeats', () => {
    const ids = LEVELS.map((l) => l.picture.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

/** Each level's starting layout, fingerprinted (see the layout test). */
const LAYOUTS: Record<string, number> = {
  heart: 2214173651,
  cactus: 2736173811,
  sun: 2831770861,
  flower: 1830517387,
  mushroom: 3926772318,
  fish: 1281153242,
  strawberry: 3654590112,
  rainbow: 2776827457,
  house: 2976012742,
  sailboat: 1980530898,
  snail: 537978103,
  ladybug: 4076925694,
  turtle: 2988187423,
  teacup: 2634296675,
  whale: 2433246119,
  balloon: 2071885019,
  moon: 3110715057,
  lighthouse: 669848959,
  cupcake: 693518399,
  penguin: 1697805421,
  bunny: 3506540687,
  cat: 3186262206,
  owl: 3371521068,
  dog: 385444540,
  tree: 1664147656,
};
