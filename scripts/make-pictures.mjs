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
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.g = Array.from({ length: h }, () => Array(w).fill(null));
  }
  set(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y][x] = c;
  }
  get(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.g[y][x] : null;
  }
  each(test, c, only) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (test(x + 0.5, y + 0.5) && (!only || only.includes(this.g[y][x]))) this.g[y][x] = c;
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
  /** Thick line made of circles. */
  stroke(pts, r, c, only) {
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
  const p = new Pic(32, 32);
  p.stroke([[21, 27], [26, 24], [27.5, 19], [26, 15.5]], 1.5, 1); // tail
  p.ellipse(14, 23.5, 9, 7.6, 1); // body
  p.poly([[5.5, 9], [6.5, 1.5], [12, 5]], 1); // ears
  p.poly([[16, 5], [21.5, 1.5], [22.5, 9]], 1);
  p.poly([[7.2, 6.5], [7.6, 3.4], [10, 5.2]], 4);
  p.poly([[18, 5.2], [20.4, 3.4], [20.8, 6.5]], 4);
  p.ellipse(14, 11, 9, 7.2, 1); // head
  p.ellipse(14, 23.5, 4.4, 5.5, 3, [1]); // chest
  p.ellipse(14, 14.6, 4.2, 2.6, 3, [1]); // muzzle
  p.ellipse(10, 30.2, 2.8, 1.6, 3); // paws
  p.ellipse(18, 30.2, 2.8, 1.6, 3);
  p.stroke([[25.6, 17], [26.8, 16]], 0.7, 2); // tail tip stripe
  p.rect(9, 8, 10, 9, 5); // eyes
  p.rect(17, 8, 18, 9, 5);
  for (const x of [12, 14, 16]) p.rect(x - 1, 4, x - 1, 6, 2); // forehead stripes
  for (const y of [19, 22, 25]) {
    p.rect(5, y, 7, y, 2, [1]);
    p.rect(20, y, 22, y, 2, [1]);
  }
  p.circle(26.5, 27.5, 4, 6); // yarn
  p.outline(0);
  p.stroke([[23.5, 26], [26, 24.6], [29.5, 25.5]], 0.5, 7, [6]);
  p.stroke([[23.6, 29], [27, 27.5], [29.8, 28.5]], 0.5, 7, [6]);
  p.set(10, 9, 0); // pupils
  p.set(18, 9, 0);
  p.rect(13, 12, 14, 12, 4); // nose
  p.set(13, 14, 0); // mouth
  p.set(14, 14, 0);
  return {
    id: 'cat', name: 'Napping Cat',
    palette: ['#4a3b5c', '#ffa53d', '#b8452a', '#fff4e0', '#ff8fc0', '#3ecf6e', '#4d7cff', '#a8ecff'],
    grid: p.g,
  };
}

function tree() {
  // 0 dark green, 1 green, 2 light green, 3 apple, 4 apple shine, 5 trunk, 6 trunk dark, 7 grass, 8 flowers
  const p = new Pic(32, 40);
  p.ellipse(16, 37, 15.5, 3.2, 7); // grass mound
  p.poly([[12.5, 22], [19.5, 22], [20, 33], [23, 36.5], [9, 36.5], [12, 33]], 5); // trunk
  p.stroke([[14.5, 25], [14.5, 34]], 0.5, 6, [5]);
  p.stroke([[17.5, 27], [17.5, 33]], 0.5, 6, [5]);
  for (const [x, y, r] of [[16, 14, 10.5], [8, 16.5, 6.5], [24, 16.5, 6.5], [11.5, 8, 6.5], [20.5, 8, 6.5], [16, 5, 5]]) p.circle(x, y, r, 1);
  for (const [x, y, r] of [[10.5, 7, 3.4], [18.5, 5, 3], [6.5, 14.5, 3], [14, 12, 3]]) p.circle(x, y, r, 2, [1]);
  p.outline(0);
  for (const [x, y] of [[9, 11], [21, 11], [15, 17], [6, 19], [25, 19], [19, 15], [11, 19], [16, 7]]) {
    p.rect(x, y, x + 1, y + 1, 3, [1, 2]);
    p.set(x, y, 4);
  }
  for (const [x, y] of [[4, 36], [8, 38], [25, 36], [28, 38], [21, 38], [2, 38]]) p.set(x, y, 8);
  return {
    id: 'tree', name: 'Apple Tree',
    palette: ['#1f5e45', '#46b04f', '#d2f06a', '#ff3b4f', '#ffffff', '#b07040', '#5a3424', '#3fb6c8', '#b89cff'],
    grid: p.g,
  };
}

function dog() {
  // 0 outline, 1 tan, 2 cream, 3 ears, 4 nose, 5 tongue+cheeks, 6 ball stripe, 7 collar, 8 tag, 9 ball
  const p = new Pic(40, 40);
  p.ellipse(20, 32, 10.5, 8, 1); // body
  p.ellipse(20, 32.5, 5, 6.5, 2, [1]); // chest
  p.ellipse(13.5, 37.5, 3.2, 1.6, 2); // paws
  p.ellipse(26.5, 37.5, 3.2, 1.6, 2);
  p.rect(11, 24, 28, 25, 7, [1, 2]); // collar
  p.ellipse(8.5, 16, 4, 8.5, 3); // ears
  p.ellipse(31.5, 16, 4, 8.5, 3);
  p.ellipse(20, 14.5, 11, 10, 1); // head
  p.ellipse(20, 19.8, 6.5, 4.6, 2, [1]); // muzzle
  p.ellipse(20, 9.5, 2, 5, 2, [1]); // blaze
  p.circle(35, 34.5, 3.6, 9); // ball
  p.outline(0);
  p.seam(3, [1], 0); // ear edges
  p.circle(15.5, 13.5, 1.5, 4); // eyes
  p.circle(24.5, 13.5, 1.5, 4);
  p.set(15, 13, 2);
  p.set(24, 13, 2);
  p.ellipse(20, 17.6, 2.4, 1.5, 4); // nose
  p.set(19, 20, 0); // mouth
  p.set(20, 19, 0);
  p.set(21, 20, 0);
  p.ellipse(20, 22.2, 1.6, 1.6, 5); // tongue
  p.rect(12, 18, 13, 18, 5); // cheeks
  p.rect(26, 18, 27, 18, 5);
  p.circle(20, 27.6, 1.5, 8); // tag
  p.stroke([[31.6, 33.5], [38.4, 35.5]], 0.6, 6, [9]); // ball stripe
  return {
    id: 'dog', name: 'Good Puppy',
    palette: ['#6a4a8c', '#e0a060', '#fff6ea', '#8a4f2c', '#1c1c24', '#ff7aa8', '#4cc96a', '#e3283c', '#ffc61a', '#4a8cff'],
    grid: p.g,
  };
}

const pictures = [heart, sun, mushroom, flower, cactus, fish(), house(), cat(), tree(), dog()];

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
  console.log(`${pic.id.padEnd(9)} ${pic.grid[0].length}x${pic.grid.length}  colors ${pic.palette.length}  gems ${cells}`);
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
