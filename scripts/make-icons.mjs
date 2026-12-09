// Renders the app icon (a faceted heart gem on a pastel tile) in code and
// writes the PNGs to public/icons. Run: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from './png.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const heart = Array.from({ length: 32 }, (_, i) => {
  const t = (i / 32) * Math.PI * 2;
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x / 17, -y / 17 - 0.08];
});

const inPoly = (pts, x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const BASE = [240, 107, 139];
const WHITE = [255, 255, 255];
const INK = [40, 24, 60];

/** Build the layers for a gem of radius r at (cx, cy), in a unit space. */
function gemLayers(cx, cy, r) {
  const P = heart.map(([x, y]) => [cx + x * r, cy + y * r]);
  const k = 0.52;
  const I = heart.map(([x, y]) => [cx + (x * k - 0.08) * r, cy + (y * k - 0.1) * r]);
  const layers = [{ poly: heart.map(([x, y]) => [cx + x * r, cy + y * r + r * 0.07]), color: () => [120, 70, 140, 0.22] }];
  layers.push({ poly: P, color: () => [...BASE, 1] });
  for (let i = 0; i < P.length; i++) {
    const j = (i + 1) % P.length;
    const mx = (heart[i][0] + heart[j][0]) / 2;
    const my = (heart[i][1] + heart[j][1]) / 2;
    const len = Math.hypot(mx, my) || 1;
    const shade = (mx / len) * -0.55 + (my / len) * -0.83;
    const c = shade > 0 ? lerp(BASE, WHITE, shade * 0.45) : lerp(BASE, INK, -shade * 0.32);
    layers.push({ poly: [P[i], P[j], I[j], I[i]], color: () => [...c, 1] });
  }
  layers.push({
    poly: I,
    color: (x, y) => [...lerp(lerp(BASE, WHITE, 0.45), lerp(BASE, WHITE, 0.08), Math.min(1, Math.max(0, ((x - cx) + (y - cy)) / (2 * r) + 0.5))), 1],
  });
  // Glint (ellipse) and a twinkle.
  layers.push({
    test: (x, y) => {
      const dx = x - (cx - r * 0.32);
      const dy = y - (cy - r * 0.38);
      const a = -0.6;
      const u = dx * Math.cos(a) + dy * Math.sin(a);
      const v = -dx * Math.sin(a) + dy * Math.cos(a);
      return (u / (r * 0.17)) ** 2 + (v / (r * 0.09)) ** 2 <= 1;
    },
    color: () => [255, 255, 255, 0.85],
  });
  return layers;
}

function twinkle(cx, cy, r) {
  return {
    test: (x, y) => {
      const dx = Math.abs(x - cx) / r;
      const dy = Math.abs(y - cy) / r;
      return Math.sqrt(dx) + Math.sqrt(dy) <= 1;
    },
    color: () => [255, 255, 255, 0.95],
  };
}

function render(size, { maskable }) {
  const rgba = new Uint8Array(size * size * 4);
  const r = maskable ? 0.27 : 0.34;
  const layers = [...gemLayers(0.5, 0.53, r), twinkle(0.77, 0.24, 0.075), twinkle(0.22, 0.8, 0.05), twinkle(0.84, 0.72, 0.04)];
  const SS = 4;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      let acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / size;
          const y = (py + (sy + 0.5) / SS) / size;
          // Background: pastel diagonal gradient (full bleed; iOS rounds corners itself).
          let c = lerp([253, 236, 246], [232, 222, 255], (x + y) / 2);
          for (const L of layers) {
            const hit = L.poly ? inPoly(L.poly, x, y) : L.test(x, y);
            if (!hit) continue;
            const [r2, g2, b2, a] = L.color(x, y);
            c = lerp(c, [r2, g2, b2], a);
          }
          acc = acc.map((v, i) => v + c[i]);
        }
      rgba.set([...acc.map((v) => Math.round(v / (SS * SS))), 255], (py * size + px) * 4);
    }
  return encodePng(size, size, rgba);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'apple-touch-icon.png'), render(180, { maskable: false }));
writeFileSync(join(OUT, 'icon-192.png'), render(192, { maskable: false }));
writeFileSync(join(OUT, 'icon-512.png'), render(512, { maskable: false }));
writeFileSync(join(OUT, 'icon-maskable-512.png'), render(512, { maskable: true }));
console.log('icons written to', OUT);
