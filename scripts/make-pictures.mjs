// Draws the original level pictures and writes them as level JSON to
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

// ---- Levels 11–20 -------------------------------------------------------------

function strawberry() {
  // 0 outline, 1 red, 2 shine, 3 seeds, 4 leaves, 5 stem
  const p = new Pic(20, 22);
  p.ellipse(10, 11, 8.6, 6.4, 1);
  p.poly([[1.5, 11.5], [18.5, 11.5], [14, 18.5], [10, 21], [6, 18.5]], 1);
  p.ellipse(5.4, 10.5, 1.4, 2.6, 2, [1]);
  for (const [x, y] of [[10, 10], [14.5, 11.5], [7.5, 14], [12, 16]]) p.block(x, y, 2, 2, 3, [1]);
  p.poly([[2, 6.5], [7, 3.8], [10, 4.8], [13, 3.8], [18, 6.5], [13.5, 8.6], [10, 7.2], [6.5, 8.6]], 4);
  p.rect(9, 0, 10, 3, 5);
  p.outline(0);
  return { id: 'strawberry', name: 'Sweet Strawberry', palette: ['#6b2a4a', '#ff4466', '#ffc2cc', '#ffe36e', '#3fbf5a', '#7a5230'], grid: p.g };
}

function ladybug() {
  // 0 outline and spots, 1 red, 2 leaf, 3 leaf vein, 4 eyes
  const p = new Pic(22, 22);
  p.poly([[0.5, 21.5], [2.5, 10], [8, 3.5], [21.5, 0.5], [19.5, 13], [12.5, 19.5]], 2);
  p.stroke([[1, 21], [19, 3]], 0.6, 3, [2]);
  p.stroke([[6.5, 15.5], [5, 9]], 0.5, 3, [2]);
  p.stroke([[12.5, 9.5], [18, 10]], 0.5, 3, [2]);
  p.circle(12, 6.5, 3.4, 0); // head
  p.stroke([[10.5, 3.5], [8.5, 0.5]], 0.5, 0);
  p.stroke([[13.5, 3.5], [15.5, 0.5]], 0.5, 0);
  p.circle(12, 13, 6.6, 1); // shell
  p.rect(11, 7, 12, 19, 0, [1]); // wing split
  for (const [x, y] of [[8.6, 10.6], [15.4, 10.6], [8, 15], [16, 15]]) p.block(x, y, 2, 2, 0, [1]);
  p.block(10, 5.4, 2, 1, 4);
  p.block(14, 5.4, 2, 1, 4);
  p.outline(0);
  return { id: 'ladybug', name: 'Ladybug', palette: ['#2b2440', '#ff3b3b', '#7ad06a', '#2f8a4a', '#ffffff'], grid: p.g };
}

function sailboat() {
  // 0 mast, 1 hull, 2 sails, 3 sail stripe and flag, 4 sea, 5 wave tops, 6 sun
  const p = new Pic(24, 24);
  p.circle(20, 3.8, 3.2, 6);
  p.rect(0, 18, 23, 23, 4);
  for (const y of [19.4, 22.2]) p.stroke([[-1, y], [2, y - 0.9], [5, y], [8, y - 0.9], [11, y], [14, y - 0.9], [17, y], [20, y - 0.9], [23, y], [25, y - 0.9]], 0.5, 5, [4]);
  p.poly([[2.5, 15.5], [21.5, 15.5], [18, 19.6], [6, 19.6]], 1);
  p.rect(11, 1, 11, 15, 0);
  p.poly([[12.2, 2.5], [12.2, 15.2], [20.5, 15.2]], 2);
  p.poly([[10.8, 4.5], [10.8, 15.2], [3.5, 15.2]], 2);
  p.each((x, y) => y > 10 && y < 12.2, 3, [2]);
  p.poly([[12, 0], [12, 2.2], [15.5, 1.1]], 3);
  return { id: 'sailboat', name: 'Little Sailboat', palette: ['#5a4632', '#b8643c', '#fffaf0', '#ff5d73', '#2f7fd6', '#9be3ff', '#ffcf33'], grid: p.g };
}

function cupcake() {
  // 0 outline, 1 wrapper, 2 wrapper stripes, 3 frosting, 4 frosting shade, 5 cherry, 6 sprinkles
  const p = new Pic(22, 28);
  p.poly([[2.5, 18.5], [19.5, 18.5], [17.2, 27], [4.8, 27]], 1);
  for (const x of [5.5, 9, 12.5, 16]) p.stroke([[x, 19], [x + (11 - x) * 0.14, 26.5]], 0.55, 2, [1]);
  p.ellipse(11, 17.5, 10, 2.6, 3);
  p.ellipse(11, 14, 8.4, 2.8, 3);
  p.ellipse(11, 10.5, 6.6, 2.6, 3);
  p.ellipse(11, 7.6, 4.2, 2.2, 3);
  p.each((x, y) => x + 0.45 * y > 22.5, 4, [3]);
  p.circle(11, 4, 2.2, 5);
  p.stroke([[11.5, 2], [13.5, 0]], 0.5, 0);
  for (const [x, y] of [[6, 16.6], [13, 17.6], [9, 13.2], [15, 13.6], [8.4, 10], [12.6, 8.2], [4.6, 13.6]]) p.block(x, y, 2, 1, 6, [3, 4]);
  p.outline(0);
  return { id: 'cupcake', name: 'Party Cupcake', palette: ['#5a3d6b', '#6ec6ff', '#2f7fd0', '#ffc2e0', '#ff7ab8', '#e3283c', '#ffe14d'], grid: p.g };
}

function rainbow() {
  // 0 outline, 1–6 rainbow, 7 clouds
  const p = new Pic(28, 21);
  [1, 2, 3, 4, 5, 6].forEach((c, i) => p.each((x, y) => {
    const d = Math.hypot(x - 14, y - 17.5);
    return y < 17.5 && d <= 13.6 - 1.8 * i && d > 11.8 - 1.8 * i;
  }, c));
  for (const [cx, s] of [[4.5, 1], [23.5, -1]]) {
    p.ellipse(cx, 16.6, 4.4, 2.3, 7);
    p.ellipse(cx + 2.6 * s, 14.6, 2.6, 2.4, 7);
    p.ellipse(cx - 1.2 * s, 14.4, 2.2, 2, 7);
  }
  p.outline(0);
  return { id: 'rainbow', name: 'Rainbow', palette: ['#4b3d73', '#ff4d5e', '#ff9a3c', '#ffe14d', '#4cc96a', '#4a9cff', '#9b6bff', '#ffffff'], grid: p.g };
}

function balloon() {
  // 0 outline, 1 red, 2 yellow, 3 teal, 4 basket, 5 ropes, 6 clouds
  const p = new Pic(24, 32);
  p.ellipse(4, 25, 3.6, 1.8, 6);
  p.ellipse(5.8, 23.6, 2.2, 1.8, 6);
  p.ellipse(20.2, 28.4, 2.8, 1.5, 6);
  p.ellipse(19.2, 27.2, 1.8, 1.4, 6);
  const hw = (y) => (y <= 13 ? Math.sqrt(Math.max(0, 81 - (y - 10) ** 2)) : 8.5 - (y - 13) * (6 / 8.5));
  const stripes = [1, 2, 3, 2, 1];
  p.each((x, y) => y > 1 && y < 21.5 && Math.abs(x - 12) < hw(y), 1);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 24; x++) {
    if (p.g[y][x] !== 1) continue;
    const u = (x + 0.5 - 12) / hw(y + 0.5);
    p.g[y][x] = stripes[Math.min(4, Math.max(0, Math.floor((u + 1) * 2.5)))];
  }
  p.stroke([[9.5, 21.5], [10, 25]], 0.4, 5);
  p.stroke([[14.5, 21.5], [14, 25]], 0.4, 5);
  p.rect(9, 25, 15, 29, 4);
  p.outline(0);
  return { id: 'balloon', name: 'Hot Air Balloon', palette: ['#4a3b66', '#ff5a5f', '#ffd23f', '#2ec4b6', '#b07040', '#e8c9a0', '#ffffff'], grid: p.g };
}

function snail() {
  // 0 outline, 1 shell, 2 spiral, 3 body, 4 grass, 5 petals, 6 flower center
  const p = new Pic(28, 22);
  p.rect(0, 19, 27, 21, 4);
  p.ellipse(7, 19.5, 5, 1.6, 4);
  p.ellipse(22, 19.5, 6, 1.4, 4);
  p.stroke([[3, 19], [3, 13]], 0.55, 4);
  p.circle(3, 11.5, 2.4, 5);
  p.block(3, 11.5, 2, 2, 6);
  p.ellipse(15, 16.8, 10, 2.2, 3); // foot
  p.ellipse(23, 12.5, 2.8, 4.6, 3); // head
  p.stroke([[22, 9], [20.5, 3.5]], 0.5, 3);
  p.stroke([[24.5, 9], [26, 3.5]], 0.5, 3);
  p.block(20.5, 3, 2, 2, 0);
  p.block(26, 3, 2, 2, 0);
  p.circle(13, 10.5, 6.6, 1); // shell
  const pts = [];
  for (let t = 0; t <= Math.PI * 3.2; t += 0.15) { const r = 0.6 + 4.6 * (t / (Math.PI * 3.2)); pts.push([13 + r * Math.cos(t), 10.5 + r * Math.sin(t)]); }
  p.stroke(pts, 0.5, 2, [1]);
  p.block(23.5, 11.5, 2, 1, 0); // eye
  p.outline(0);
  return { id: 'snail', name: 'Garden Snail', palette: ['#4a3b5c', '#ff9f43', '#b5542a', '#c6e86a', '#43a85a', '#ff8fc8', '#ffffff'], grid: p.g };
}

function owl() {
  // 0 outline and pupils, 1 feathers, 2 belly, 3 belly marks, 4 eye white, 5 iris, 6 beak and feet, 7 branch, 8 leaves
  const p = new Pic(26, 28);
  p.stroke([[-1, 24.5], [27, 23.2]], 1.4, 7);
  p.ellipse(3.5, 21.4, 2.6, 1.3, 8);
  p.ellipse(22.5, 26.6, 2.8, 1.3, 8);
  p.poly([[4.5, 8], [5.5, 1.5], [10.5, 5]], 1);
  p.poly([[21.5, 8], [20.5, 1.5], [15.5, 5]], 1);
  p.ellipse(13, 13.5, 8.6, 9.4, 1);
  p.ellipse(13, 17, 5.6, 5.6, 2, [1]);
  for (const [x, y] of [[10.6, 15.2], [15.4, 15.2], [13, 17.6], [10.6, 20], [15.4, 20]]) p.block(x, y, 2, 1, 3, [2]);
  for (const x of [9.2, 16.8]) {
    p.circle(x, 9.8, 3.4, 4);
    p.circle(x, 9.8, 2.2, 5);
    p.block(x, 9.8, 2, 2, 0);
  }
  p.block(13, 12.6, 2, 2, 6);
  p.outline(0);
  p.block(10.6, 23.2, 3, 1, 6);
  p.block(15.4, 23.2, 3, 1, 6);
  return { id: 'owl', name: 'Night Owl', palette: ['#3d2f4f', '#8a4f2e', '#f5d9a8', '#d99050', '#ffffff', '#ffc61a', '#ff6a2a', '#8c7f96', '#5cbf5a'], grid: p.g };
}

function turtle() {
  // 0 outline and eye, 1 shell, 2 shell plates, 3 skin, 4 cheek, 5 sand, 6 shell rim
  const p = new Pic(28, 24);
  p.ellipse(14, 23.4, 14.5, 2.4, 5);
  p.ellipse(7, 19.4, 2.6, 2.6, 3);
  p.ellipse(19, 19.4, 2.6, 2.6, 3);
  p.poly([[1, 17.5], [3.5, 15], [4, 17.5]], 3);
  p.ellipse(23.4, 12.6, 3.6, 3.2, 3);
  p.ellipse(21, 15.6, 2.6, 1.6, 3);
  p.each((x, y) => y < 16 && ((x - 13) / 10.4) ** 2 + ((y - 16) / 9.6) ** 2 <= 1, 1);
  p.each((x, y) => y >= 15 && y < 17.4 && Math.abs(x - 13) < 11.2, 6);
  for (const [x, y, r] of [[13, 10.2, 2.4], [7.8, 12.4, 2], [18.2, 12.4, 2]]) p.circle(x, y, r, 2, [1]);
  p.block(24.4, 11.8, 2, 2, 0);
  p.block(25.6, 14, 2, 1, 4);
  p.outline(0);
  return { id: 'turtle', name: 'Slow Turtle', palette: ['#2a3a34', '#3f9b5a', '#b6e86a', '#9fe0d0', '#ff8fa8', '#e8d4b0', '#8a5a3a'], grid: p.g };
}

function moon() {
  // 0 outline, 1 moon and stars, 2 moon shade, 3 cap, 4 brim and pompom, 5 cloud, 6 cheek
  const p = new Pic(28, 30);
  const crescent = (x, y) => Math.hypot(x - 13, y - 17) <= 10.5 && Math.hypot(x - 19.5, y - 14) > 8.4;
  p.each(crescent, 1);
  p.each((x, y) => crescent(x, y) && Math.hypot(x - 14.2, y - 16.4) > 9.2, 2);
  p.poly([[6, 9.5], [12, 5.2], [19, 3.2], [24, 4.6], [19.5, 5.6], [13.5, 8.6], [9, 12]], 3);
  p.stroke([[6.5, 10.2], [12.5, 6]], 0.9, 4);
  p.circle(24.4, 5.6, 1.9, 4);
  p.stroke([[6, 15.6], [7.6, 16.6], [9.2, 15.8]], 0.5, 0); // sleepy eye
  p.block(7.4, 19.4, 2, 2, 6);
  p.stroke([[8.6, 22.6], [10.2, 23.4], [11.8, 22.6]], 0.5, 0); // smile
  for (const [x, y] of [[22.5, 19.5], [25.5, 11.5], [4, 3.5], [16.5, 1.6]]) {
    p.block(x, y, 3, 1, 1);
    p.block(x, y, 1, 3, 1);
  }
  p.ellipse(19.5, 27, 6.4, 2.2, 5);
  p.ellipse(16.6, 25.4, 3, 2, 5);
  p.ellipse(21.8, 25.2, 3, 2.1, 5);
  p.outline(0);
  return { id: 'moon', name: 'Sleepy Moon', palette: ['#3b3366', '#ffe68f', '#e98a3a', '#5b7cfa', '#ffffff', '#c8b8f0', '#ff9fb5'], grid: p.g };
}
function bunny() {
  // 0 outline and eyes, 1 fur, 2 ears and nose, 3 carrot, 4 carrot leaves, 5 grass, 6 belly and muzzle
  const p = new Pic(24, 28);
  p.rect(0, 25, 23, 27, 5);
  p.ellipse(4.5, 25, 4.5, 1.4, 5);
  p.ellipse(19.5, 25, 4.5, 1.3, 5);
  p.ellipse(8.5, 6.2, 2.4, 5.6, 1);
  p.ellipse(15.5, 6.2, 2.4, 5.6, 1);
  p.ellipse(8.5, 6.6, 1.1, 4, 2, [1]);
  p.ellipse(15.5, 6.6, 1.1, 4, 2, [1]);
  p.ellipse(12, 21, 7, 5, 1);
  p.ellipse(8, 25.2, 2.6, 1.4, 1);
  p.ellipse(16, 25.2, 2.6, 1.4, 1);
  p.ellipse(12, 13.5, 6.6, 5, 1);
  p.ellipse(11.4, 21.6, 4.4, 3.8, 6, [1]);
  p.ellipse(12, 16, 3, 1.8, 6, [1]);
  p.block(9.4, 13, 2, 2, 0);
  p.block(14.6, 13, 2, 2, 0);
  p.block(12, 15.6, 2, 1, 2);
  p.stroke([[17.6, 16.6], [20, 13.6]], 0.6, 4);
  p.stroke([[18.4, 17.2], [21.6, 16.2]], 0.6, 4);
  p.poly([[15.4, 16.2], [19.2, 18.6], [12.4, 24.6]], 3);
  p.outline(0);
  return { id: 'bunny', name: 'Bunny & Carrot', palette: ['#5a4a6e', '#c4b2ec', '#ff9cc4', '#ff8a1f', '#a5e05a', '#3f9a52', '#ffffff'], grid: p.g };
}

function whale() {
  // 0 outline and eye, 1 whale, 2 belly, 3 spout and wave tops, 4 sea, 5 cheek
  const p = new Pic(28, 22);
  p.rect(0, 18, 27, 21, 4);
  p.stroke([[-1, 18.6], [2, 17.8], [5, 18.6], [8, 17.8], [11, 18.6], [14, 17.8], [17, 18.6], [20, 17.8], [23, 18.6], [26, 17.8], [29, 18.6]], 0.5, 3, [4]);
  p.poly([[19, 13], [23, 9], [22, 5.5], [24.6, 7.4], [27.4, 5], [26.6, 9.6], [22.4, 15]], 1);
  p.ellipse(12, 13, 10, 6, 1);
  p.ellipse(11, 16.4, 8, 2.8, 2, [1]);
  p.block(6.4, 11.4, 2, 2, 0);
  p.block(4.8, 14.2, 2, 1, 5);
  p.stroke([[9, 6.4], [9, 3.4]], 0.6, 3);
  p.circle(6.4, 2.4, 1.4, 3);
  p.circle(11.6, 2.4, 1.4, 3);
  p.outline(0);
  return { id: 'whale', name: 'Happy Whale', palette: ['#2a3060', '#4a7fe0', '#ffffff', '#8fe0ff', '#2bb5a0', '#ff9fc0'], grid: p.g };
}

function teacup() {
  // 0 outline, 1 cup and steam, 2 cup dots, 3 tea, 4 saucer
  const p = new Pic(26, 24);
  p.ellipse(12, 21, 11.5, 2.2, 4);
  const ring = [];
  for (let a = -Math.PI / 2; a <= Math.PI / 2 + 0.01; a += 0.2) ring.push([20.2 + 3 * Math.cos(a), 13.4 + 3 * Math.sin(a)]);
  p.stroke(ring, 0.75, 1);
  p.each((x, y) => y > 9.5 && ((x - 12) / 8.6) ** 2 + ((y - 9.5) / 10.2) ** 2 <= 1, 1);
  p.ellipse(12, 9.5, 8.6, 1.6, 3);
  for (const [x, y] of [[7.4, 13.6], [12, 15.6], [16.6, 13.6]]) p.block(x, y, 2, 2, 2, [1]);
  p.stroke([[9, 6.6], [8, 4.8], [9.4, 3], [8.4, 1]], 0.55, 1);
  p.stroke([[14.4, 6.6], [13.4, 4.8], [14.8, 3], [13.8, 1]], 0.55, 1);
  p.outline(0);
  return { id: 'teacup', name: 'Bedtime Tea', palette: ['#4a3b66', '#ffffff', '#7ab8ff', '#d9a25a', '#ffb3cf'], grid: p.g };
}

function penguin() {
  // 0 outline and eyes, 1 body, 2 belly and face, 3 beak and feet, 4 scarf, 5 ice, 6 hat
  const p = new Pic(24, 30);
  p.rect(0, 26, 23, 29, 5);
  p.ellipse(12, 26, 11, 1.4, 5);
  p.ellipse(4.6, 17.4, 2, 5, 1);
  p.ellipse(19.4, 17.4, 2, 5, 1);
  p.ellipse(12, 16.4, 7.6, 9.6, 1);
  p.ellipse(12, 19, 5.2, 6.6, 2, [1]);
  p.ellipse(9.8, 10.4, 2.6, 2.6, 2, [1]);
  p.ellipse(14.2, 10.4, 2.6, 2.6, 2, [1]);
  p.block(10, 10.4, 2, 2, 0);
  p.block(14, 10.4, 2, 2, 0);
  p.block(12, 12.8, 2, 2, 3);
  p.rect(5, 14, 18, 15, 4, [1, 2]);
  p.block(16.4, 17.6, 2, 3, 4);
  p.ellipse(8.6, 25.8, 2.4, 1, 3);
  p.ellipse(15.4, 25.8, 2.4, 1, 3);
  p.each((x, y) => y < 7 && ((x - 12) / 6.4) ** 2 + ((y - 7) / 4.6) ** 2 <= 1, 6);
  p.circle(12, 1.8, 1.7, 2);
  p.outline(0);
  return { id: 'penguin', name: 'Cosy Penguin', palette: ['#1e1a2e', '#3d4f8a', '#ffffff', '#ff9a2a', '#e8394f', '#7fc8ef', '#4cc96a'], grid: p.g };
}

function lighthouse() {
  // 0 outline, 1 tower, 2 stripes and roof, 3 lamp, 4 rocks, 5 sea, 6 light beams, 7 door and windows
  const p = new Pic(24, 34);
  p.poly([[13, 6.2], [24, 2], [24, 10.6]], 6);
  p.poly([[11, 6.2], [0, 2], [0, 10.6]], 6);
  p.rect(0, 30, 23, 33, 5);
  p.ellipse(12, 30.4, 8.4, 2.6, 4);
  p.ellipse(5.4, 31.4, 4, 2, 4);
  p.poly([[7.6, 30], [16.4, 30], [14.6, 10], [9.4, 10]], 1);
  p.each((x, y) => (y > 13 && y < 16) || (y > 19 && y < 22) || (y > 25 && y < 28), 2, [1]);
  p.rect(10, 5, 13, 8, 3);
  p.poly([[8.4, 5.2], [12, 0.8], [15.6, 5.2]], 2);
  p.block(12, 17.6, 2, 2, 7);
  p.block(12, 23.6, 2, 2, 7);
  p.block(12, 28.8, 2, 3, 7);
  p.outline(0);
  return { id: 'lighthouse', name: 'Lighthouse', palette: ['#3a3350', '#fffaf0', '#e8394f', '#ffd23f', '#8a8296', '#2f7fd6', '#fff0a0', '#5a4632'], grid: p.g };
}

const pictures = [
  heart, sun, mushroom, flower, cactus, fish(), house(), cat(), tree(), dog(),
  strawberry(), ladybug(), sailboat(), cupcake(), rainbow(), balloon(), snail(), owl(), turtle(), moon(),
  bunny(), whale(), teacup(), penguin(), lighthouse(),
];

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
