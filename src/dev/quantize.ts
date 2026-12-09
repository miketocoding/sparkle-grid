import { makeRng } from '../core/rng.ts';

export interface Quantized {
  palette: string[];
  grid: (number | null)[][];
}

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/**
 * Reduce RGBA pixels to at most `k` colors with k-means (k-means++ seeding,
 * fixed seed so the same image gives the same result). Pixels with alpha
 * below 128 become empty cells. Palette is sorted by how often it is used.
 */
export function quantize(data: Uint8ClampedArray, w: number, h: number, k: number): Quantized {
  const px: [number, number, number][] = [];
  const idx: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < 128) continue;
    px.push([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
    idx.push(i);
  }
  const grid: (number | null)[][] = Array.from({ length: h }, () => Array(w).fill(null));
  if (!px.length) return { palette: [], grid };

  const unique = new Map<string, [number, number, number]>();
  for (const p of px) unique.set(p.join(','), p);
  k = Math.max(1, Math.min(k, unique.size));

  const rng = makeRng(42);
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 * 0.3 + (a[1] - b[1]) ** 2 * 0.59 + (a[2] - b[2]) ** 2 * 0.11;
  const centers: number[][] = [px[Math.floor(rng() * px.length)].slice()];
  while (centers.length < k) {
    const dist = px.map((p) => Math.min(...centers.map((c) => d2(p, c))));
    const sum = dist.reduce((a, b) => a + b, 0);
    let r = rng() * sum;
    let pick = 0;
    for (; pick < dist.length - 1 && r > dist[pick]; pick++) r -= dist[pick];
    centers.push(px[pick].slice());
  }
  const assign = new Int32Array(px.length);
  for (let iter = 0; iter < 24; iter++) {
    let changed = false;
    px.forEach((p, i) => {
      let best = 0;
      let bd = Infinity;
      centers.forEach((c, j) => {
        const d = d2(p, c);
        if (d < bd) {
          bd = d;
          best = j;
        }
      });
      if (assign[i] !== best) changed = true;
      assign[i] = best;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    px.forEach((p, i) => {
      const s = sums[assign[i]];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    sums.forEach((s, j) => {
      if (s[3]) centers[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
    if (!changed && iter > 0) break;
  }

  const counts = centers.map(() => 0);
  for (const a of assign) counts[a]++;
  const order = centers.map((_, i) => i).filter((i) => counts[i] > 0).sort((a, b) => counts[b] - counts[a]);
  const remap = new Map(order.map((old, i) => [old, i]));
  px.forEach((_, i) => {
    const cell = idx[i];
    grid[Math.floor(cell / w)][cell % w] = remap.get(assign[i])!;
  });
  return { palette: order.map((i) => hex(centers[i][0], centers[i][1], centers[i][2])), grid };
}
