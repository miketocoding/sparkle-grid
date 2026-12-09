import { describe, expect, it } from 'vitest';
import { closePairs, colorDistance } from '../src/core/color.ts';
import { LEVELS } from '../src/levels/catalog.ts';

describe('palette colors', () => {
  it('measures distance (identical = 0, black/white = 100)', () => {
    expect(colorDistance('#ff8800', '#ff8800')).toBe(0);
    expect(colorDistance('#000000', '#ffffff')).toBeCloseTo(100, 0);
  });

  it('flags look-alike pairs', () => {
    expect(closePairs(['#f06b8b', '#e8607f', '#3050ff'])).toHaveLength(1);
  });

  it.each(LEVELS.map((l) => [l.picture.id, l.picture.palette] as const))('%s has clearly different colors', (_id, palette) => {
    expect(closePairs(palette)).toEqual([]);
  });
});
