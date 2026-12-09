import { describe, expect, it } from 'vitest';
import { colorDistance, MIN_COLOR_DISTANCE } from '../src/core/color.ts';
import { LEVELS } from '../src/levels/catalog.ts';
import { setTheme, theme } from '../src/render/theme.ts';

function closest(palette: string[]): number {
  let min = Infinity;
  for (let i = 0; i < palette.length; i++) for (let j = i + 1; j < palette.length; j++) min = Math.min(min, colorDistance(palette[i], palette[j]));
  return min;
}

describe('night colors', () => {
  it.each(LEVELS.map((l) => [l.picture.id, l.picture.palette] as const))('%s: gems stay easy to tell apart at night', (_id, palette) => {
    setTheme('night');
    const night = palette.map((c) => theme().tint(c));
    setTheme('day');
    // Dimming brings colors closer; keep them at least ~3/4 as far apart as the day minimum.
    expect(closest(night)).toBeGreaterThanOrEqual(MIN_COLOR_DISTANCE * 0.72);
  });

  it('day colors are unchanged', () => {
    setTheme('day');
    expect(theme().tint('#ff4d6d')).toBe('#ff4d6d');
  });
});
