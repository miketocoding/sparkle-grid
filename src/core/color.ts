// Perceptual color distance (CIE76 ΔE in Lab). Gems of one picture must be
// easy to tell apart by color alone, on top of their different shapes.

/** Smallest ΔE allowed between two colors of the same picture. */
export const MIN_COLOR_DISTANCE = 30;

export function hexToLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function colorDistance(a: string, b: string): number {
  const p = hexToLab(a);
  const q = hexToLab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Pairs of palette indexes that are too close to tell apart, closest first. */
export function closePairs(palette: string[], min = MIN_COLOR_DISTANCE): { a: number; b: number; distance: number }[] {
  const out: { a: number; b: number; distance: number }[] = [];
  for (let a = 0; a < palette.length; a++)
    for (let b = a + 1; b < palette.length; b++) {
      const distance = colorDistance(palette[a], palette[b]);
      if (distance < min) out.push({ a, b, distance });
    }
  return out.sort((x, y) => x.distance - y.distance);
}
