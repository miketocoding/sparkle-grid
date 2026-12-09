// Draws the 10 original starter pictures and writes them as level JSON to
// src/levels/pictures/. Small ones are ASCII art, bigger ones are built from
// simple shapes. Run: npm run pictures   (add --preview <dir> for PNG previews)
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng, hexToRgb } from './png.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'levels', 'pictures');

// ---- tiny raster helpers ------------------------------------------------

class Pic {
  /**
   * A w×h grid. Shapes are given in design units; `k` grid cells per design
   * unit lets a picture designed at one size be drawn smaller.
   */
  constructor(w, h, k = 1) {
    this.w = w;
    this.h = h;
    this.k = k;
    this.g = Array.from({ length: h }, () => Array(w).fill(null));
  }
  /** One cell, in design units (rounded to the nearest cell). */
  set(x, y, c) {
    this.cell(Math.floor((x + 0.5) * this.k), Math.floor((y + 0.5) * this.k), c);
  }
  /** One cell, in grid cells. */
  cell(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y][x] = c;
  }
  get(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.g[y][x] : null;
  }
  each(test, c, only) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (test((x + 0.5) / this.k, (y + 0.5) / this.k) && (!only || only.includes(this.g[y][x]))) this.g[y][x] = c;
  }
  /** A block exactly w×h grid cells, centered on design point (cx, cy). */
  block(cx, cy, w, h, c, only) {
    const x0 = Math.round(cx * this.k - w / 2);
    const y0 = Math.round(cy * this.k - h / 2);
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++)
        if (x >= 0 && y >= 0 && x < this.w && y < this.h && (!only || only.includes(this.g[y][x]))) this.g[y][x] = c;
  }
  rect(x0, y0, x1, y1, c, only) {
    this.each((x, y) => x > x0 && x < x1 + 1 && y > y0 && y < y1 + 1, c, only);
  }
  ellipse(cx, cy, rx, ry, c, only) {
    this.each((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c, only);
  }
  circle(cx, cy, r, c, only) {
    this.ellipse(cx, cy, r, r, c, only);
  }
  poly(pts, c, only) {
    this.each((x, y) => inPoly(pts, x, y), c, only);
  }
  /** Thick line made of circles (at least one cell wide). */
  stroke(pts, r, c, only) {
    r = Math.max(r, 0.62 / this.k);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3);
      for (let k = 0; k <= n; k++) this.circle(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, r, c, only);
    }
  }
  /** Paint empty cells next to the shape (4-neighbours; diag adds corners). */
  outline(c, diag = false) {
    const add = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.g[y][x] !== null) continue;
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        if (diag) n.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
        if (n.some(([dx, dy]) => { const v = this.get(x + dx, y + dy); return v !== null && v !== c; })) add.push([x, y]);
      }
    for (const [x, y] of add) this.g[y][x] = c;
  }
  /** Cells of color `a` touching a color in `others` become `c`. */
  seam(a, others, c) {
    const add = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.g[y][x] !== a) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => others.includes(this.get(x + dx, y + dy)))) add.push([x, y]);
      }
    for (const [x, y] of add) this.g[y][x] = c;
  }
}

function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function ascii(rows) {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`row ${i} is ${r.length} wide, expected ${w}`);
  });
  return rows.map((r) => [...r].map((ch) => (ch === '.' ? null : Number(ch))));
}

// ---- 16x16 pictures (ASCII) -------------------------------------------

const heart = {
  id: 'heart',
  name: 'Heart',
  // 0 outline, 1 red, 2 inner pink heart, 3 shine
  palette: ['#6b3fa0', '#ff4d6d', '#ffb3cf', '#ffffff'],
  grid: ascii([
    '................',
    '..0000....0000..',
    '.011110..011110.',
    '0133111001111110',
    '0131222112221110',
    '0112222222222110',
    '0112222222222110',
    '.01122222222110.',
    '..011222222110..',
    '...0112222110...',
    '....01122110....',
    '.....011110.....',
    '......0110......',
    '.......00.......',
    '................',
    '................',
  ]),
};

const sun = {
  id: 'sun',
  name: 'Sunny',
  palette: ['#ff5f3d', '#ffd23f', '#fffbea', '#7a4a2a'],
  grid: ascii([
    '................',
    '.......00.......',
    '..0....00....0..',
    '...0........0...',
    '......2211......',
    '.....122211.....',
    '....12221111....',
    '.00.11311311.00.',
    '.00.11111111.00.',
    '....13111131....',
    '.....133331.....',
    '......1111......',
    '...0........0...',
    '..0....00....0..',
    '.......00.......',
    '................',
  ]),
};

const mushroom = {
  id: 'mushroom',
  name: 'Mushroom',
  palette: ['#5b3a6e', '#ff4f4f', '#ffffff', '#e0a868'],
  grid: ascii([
    '................',
    '.....000000.....',
    '...0011111100...',
    '..011221111110..',
    '.01122211122110.',
    '.01112111122210.',
    '0111111111112110',
    '0122111111111110',
    '0122211122111110',
    '.00000000000000.',
    '....03333330....',
    '....03333330....',
    '....03033030....',
    '....03333330....',
    '.....000000.....',
    '................',
  ]),
};

const flower = {
  id: 'flower',
  name: 'Flower',
  palette: ['#ff7eb6', '#ffe14d', '#ff7a1a', '#5cc26a', '#1d7f8c'],
  grid: ascii([
    '................',
    '.......00.......',
    '......0000......',
    '..000111111000..',
    '.00001122110000.',
    '.00001222210000.',
    '.00001222210000.',
    '.00001122110000.',
    '..000111111000..',
    '......0000......',
    '.......00.......',
    '.......33.......',
    '..44...33...44..',
    '...444.33.444...',
    '....44433444....',
    '.......33.......',
  ]),
};

const cactus = {
  id: 'cactus',
  name: 'Cactus',
  palette: ['#3fa34d', '#d4f5a0', '#ff4fa0', '#c8552e', '#ffcf5a'],
  grid: ascii([
    '.......22.......',
    '......0220......',
    '......0100......',
    '......0100......',
    '..00..0100......',
    '..01..0100..00..',
    '..01..0100..01..',
    '..01000100..01..',
    '...00001000001..',
    '......0100......',
    '......0100......',
    '...4444444444...',
    '....33333333....',
    '....33333333....',
    '.....333333.....',
    '................',
  ]),
};

// ---- Larger pictures (shapes) -----------------------------------------

function fish() {
  // 0 navy, 1 orange, 2 peach, 3 white, 4 coral, 5 sky
  const p = new Pic(24, 16);
  p.poly([[16, 8], [22.5, 2.5], [21, 8], [22.5, 13.5]], 4); // tail
  p.poly([[6, 4], [11, 0.8], [15, 4]], 4); // top fin
  p.ellipse(10, 8, 8.4, 5.2, 1); // body
  p.ellipse(10, 11, 7, 2.6, 2, [1]); // belly
  p.rect(5, 2, 6, 14, 3, [1, 2]); // stripes
  p.rect(11, 2, 12, 14, 3, [1, 2]);
  p.poly([[9, 10], [13, 13.5], [9, 13]], 4, [1, 2, 3]); // side fin
  p.outline(0);
  p.set(3, 6, 0); // eye
  p.set(2, 9, 0); // mouth
  p.set(1, 9, null);
  p.circle(22, 1.5, 0.9, 5);
  p.set(19, 1, 5);
  p.set(23, 4, 5);
  return { id: 'fish', name: 'Little Fish', palette: ['#34408a', '#ff8a1f', '#ffe066', '#ffffff', '#ff4f9a', '#6fd0ff'], grid: p.g };
}

function house() {
  // 0 outline, 1 roof, 2 wall, 3 door, 4 window, 5 chimney, 6 grass
  const p = new Pic(24, 24);
  p.rect(15, 3, 17, 9, 5); // chimney
  p.rect(4, 11, 19, 20, 2); // walls
  p.poly([[1.5, 12], [12, 1.6], [22.5, 12]], 1); // roof
  p.circle(12, 8.2, 1.6, 4); // attic window
  p.rect(10, 15, 13, 20, 3); // door
  p.rect(6, 13, 8, 15, 4);
  p.rect(15, 13, 17, 15, 4);
  p.outline(0);
  p.seam(2, [1], 0); // roof edge
  p.set(12, 18, 0); // door knob
  p.rect(0, 21, 23, 23, 6, [null]);
  p.ellipse(3, 21, 3, 1.6, 6, [null]);
  p.ellipse(20, 21, 3.5, 1.6, 6, [null]);
  return { id: 'house', name: 'Cosy House', palette: ['#4b3d66', '#e8394f', '#fff3d6', '#8b5a3c', '#6cc4ff', '#a98be6', '#4cbf5c'], grid: p.g };
}

function cat() {
  // 0 outline, 1 orange, 2 dark orange, 3 cream, 4 pink, 5 green, 6 yarn, 7 yarn light
  // Designed on a 32 grid, drawn at 26×26.
  const p = new Pic(26, 26, 26 / 32);
  p.stroke([[21, 27], [26, 24], [27.5, 19], [26, 15.5]], 1.6, 1); // tail
  p.ellipse(14, 23.5, 9, 7.6, 1); // body
  p.poly([[5.5, 9], [6.5, 1.5], [12, 5]], 1); // ears
  p.poly([[16, 5], [21.5, 1.5], [22.5, 9]], 1);
  p.poly([[6.8, 6.8], [7.4, 2.8], [10.6, 5.4]], 4);
  p.poly([[17.4, 5.4], [20.6, 2.8], [21.2, 6.8]], 4);
  p.ellipse(14, 11, 9, 7.2, 1); // head
  p.ellipse(14, 23.5, 4.4, 5.5, 3, [1]); // chest
  p.ellipse(14, 14.8, 4.4, 2.8, 3, [1]); // muzzle
  p.ellipse(10, 30.2, 2.8, 1.6, 3); // paws
  p.ellipse(18, 30.2, 2.8, 1.6, 3);
  p.stroke([[25.4, 17.2], [27, 16]], 0.9, 2); // tail tip
  p.block(9.6, 8.8, 2, 2, 5); // eyes: green, with a dark lower half
  p.block(18.4, 8.8, 2, 2, 5);
  p.block(9.6, 9.6, 2, 1, 0);
  p.block(18.4, 9.6, 2, 1, 0);
  p.block(14, 4.8, 3, 2, 2, [1]); // forehead patch
  for (const y of [19.5, 24]) {
    p.block(6, y, 2, 2, 2, [1]); // side stripes
    p.block(22, y, 2, 2, 2, [1]);
  }
  p.circle(26.5, 27.5, 4, 6); // yarn
  p.outline(0);
  p.stroke([[23.5, 26.2], [29.5, 25.6]], 0.5, 7, [6]);
  p.stroke([[23.6, 29], [29.8, 28.6]], 0.5, 7, [6]);
  p.block(14, 12.8, 2, 1, 4); // nose
  p.block(14, 14.2, 2, 1, 0); // mouth
  return {
    id: 'cat', name: 'Napping Cat',
    palette: ['#4a3b5c', '#ffa53d', '#b8452a', '#fff4e0', '#ff8fc0', '#3ecf6e', '#4d7cff', '#a8ecff'],
    grid: p.g,
  };
}

function tree() {
  // 0 dark green, 1 green, 2 light green, 3 apple, 4 trunk, 5 trunk dark, 6 grass
  // Designed on a 32×40 grid, drawn at 26×32.
  const p = new Pic(26, 32, 26 / 32);
  p.ellipse(16, 37, 15.5, 3.4, 6); // grass mound
  p.poly([[12.5, 22], [19.5, 22], [20, 33], [23, 36.5], [9, 36.5], [12, 33]], 4); // trunk
  p.stroke([[14.6, 25], [14.6, 34]], 0.6, 5, [4]);
  p.stroke([[17.6, 27], [17.6, 33]], 0.6, 5, [4]);
  for (const [x, y, r] of [[16, 14, 10.5], [8, 16.5, 6.5], [24, 16.5, 6.5], [11.5, 8, 6.5], [20.5, 8, 6.5], [16, 5, 5]]) p.circle(x, y, r, 1);
  for (const [x, y, r] of [[10.5, 7, 3.6], [18.5, 5, 3.2], [6.5, 14.5, 3.2], [14, 12, 3.2]]) p.circle(x, y, r, 2, [1]);
  p.outline(0);
  // Apples: 2×2, all one color, so each is one group to place.
  for (const [x, y] of [[9.5, 11.5], [21.5, 11.5], [15.5, 17.5], [6.5, 19.5], [25.5, 19.5], [19.5, 15.5], [11.5, 19.5], [16.5, 7.5]]) p.block(x, y, 2, 2, 3, [1, 2]);
  return {
    id: 'tree', name: 'Apple Tree',
    palette: ['#1f5e45', '#46b04f', '#d2f06a', '#ff3b4f', '#b07040', '#5a3424', '#3fb6c8'],
    grid: p.g,
  };
}

function dog() {
  // 0 outline, 1 tan, 2 cream, 3 ears, 4 eyes+nose, 5 tongue+cheeks, 6 ball stripe, 7 collar, 8 tag, 9 ball
  // Designed on a 40 grid, drawn at 28×28.
  const p = new Pic(28, 28, 28 / 40);
  p.ellipse(20, 32, 10.5, 8, 1); // body
  p.ellipse(20, 32.5, 5, 6.5, 2, [1]); // chest
  p.ellipse(13.5, 37.5, 3.4, 1.8, 2); // paws
  p.ellipse(26.5, 37.5, 3.4, 1.8, 2);
  p.rect(11, 24, 28, 25.4, 7, [1, 2]); // collar
  p.ellipse(8.5, 16, 4.2, 8.5, 3); // ears
  p.ellipse(31.5, 16, 4.2, 8.5, 3);
  p.ellipse(20, 14.5, 11, 10, 1); // head
  p.ellipse(20, 19.8, 6.8, 4.8, 2, [1]); // muzzle
  p.ellipse(20, 9.5, 2.4, 5, 2, [1]); // blaze
  p.circle(35, 34.5, 3.8, 9); // ball
  p.outline(0);
  p.seam(3, [1], 0); // ear edges
  p.block(15.5, 13.5, 2, 2, 4); // eyes
  p.block(24.5, 13.5, 2, 2, 4);
  p.block(20, 17.8, 3, 2, 4); // nose
  p.block(20, 22.4, 2, 2, 5); // tongue
  p.block(12.6, 18.4, 2, 1, 5); // cheeks
  p.block(27.4, 18.4, 2, 1, 5);
  p.block(20, 28, 2, 2, 8); // tag
  p.stroke([[31.6, 33.5], [38.4, 35.5]], 0.7, 6, [9]); // ball stripe
  return {
    id: 'dog', name: 'Good Puppy',
    palette: ['#6a4a8c', '#e0a060', '#fff6ea', '#8a4f2c', '#1c1c24', '#ff7aa8', '#4cc96a', '#e3283c', '#ffc61a', '#4a8cff'],
    grid: p.g,
  };
}

const pictures = [heart, sun, mushroom, flower, cactus, fish(), house(), cat(), tree(), dog()];

/** Sizes of same-color areas (cells touching in 8 directions, like the game). */
function groupSizes(grid) {
  const h = grid.length;
  const w = grid[0].length;
  const seen = grid.map((r) => r.map(() => false));
  const out = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (seen[y][x] || grid[y][x] === null) continue;
      const c = grid[y][x];
      const q = [[x, y]];
      seen[y][x] = true;
      for (let i = 0; i < q.length; i++) {
        const [qx, qy] = q[i];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = qx + dx;
            const ny = qy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny][nx] || grid[ny][nx] !== c) continue;
            seen[ny][nx] = true;
            q.push([nx, ny]);
          }
      }
      out.push(q.length);
    }
  return out;
}

// ---- write ------------------------------------------------------------------

mkdirSync(OUT, { recursive: true });
for (const pic of pictures) {
  const used = new Set(pic.grid.flat().filter((v) => v !== null));
  if (used.size !== pic.palette.length) console.warn(`${pic.id}: palette ${pic.palette.length}, used ${used.size}`);
  const json = JSON.stringify({ id: pic.id, name: pic.name, palette: pic.palette, grid: pic.grid })
    .replace(/\],\[/g, '],\n    [')
    .replace('"grid":[[', '"grid":[\n    [');
  writeFileSync(join(OUT, `${pic.id}.json`), json + '\n');
  const cells = pic.grid.flat().filter((v) => v !== null).length;
  const sizes = groupSizes(pic.grid);
  const ones = sizes.filter((n) => n === 1).length;
  const twos = sizes.filter((n) => n === 2).length;
  console.log(`${pic.id.padEnd(9)} ${pic.grid[0].length}x${pic.grid.length}  colors ${pic.palette.length}  gems ${cells}  areas ${sizes.length}  single cells ${ones}  pairs ${twos}`);
}

const previewDir = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1] : null;
if (previewDir) {
  mkdirSync(previewDir, { recursive: true });
  const S = 12;
  for (const pic of pictures) {
    const w = pic.grid[0].length * S;
    const h = pic.grid.length * S;
    const rgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = pic.grid[Math.floor(y / S)][Math.floor(x / S)];
        const [r, g, b] = v === null ? ((Math.floor(x / S) + Math.floor(y / S)) % 2 ? [236, 232, 244] : [246, 243, 250]) : hexToRgb(pic.palette[v]);
        rgba.set([r, g, b, 255], (y * w + x) * 4);
      }
    writeFileSync(join(previewDir, `${pic.id}.png`), encodePng(w, h, rgba));
  }
}
