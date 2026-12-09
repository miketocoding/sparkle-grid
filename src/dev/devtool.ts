// Level maker: paint a grid or quantize a PNG, export level JSON, and check
// the picture works as a level. Runs fully in the browser, nothing uploads.

import { MAX_H, MAX_W } from '../core/constants.ts';
import type { LevelPicture } from '../core/types.ts';
import { buildBoard, colorCounts, overHalfColor } from '../core/board.ts';
import { isValidStart, scramble } from '../core/scramble.ts';
import { BEAD, drawBead, drawCellSquare } from '../render/gems.ts';
import { quantize } from './quantize.ts';
import { closePairs, MIN_COLOR_DISTANCE } from '../core/color.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('grid');
const ctx = canvas.getContext('2d')!;

let w = 16;
let h = 16;
let palette = ['#ff8fb8', '#ffd45c', '#6cc070', '#5a4660'];
let grid: (number | null)[][] = blank(w, h);
let selected = 0;
let tool: 'paint' | 'fill' | 'erase' = 'paint';
/** Scrambled start shown over the picture, until the next edit. */
let preview: { pic: LevelPicture; gems: Int16Array } | null = null;
// Any edit ends the preview.
for (const ev of ['pointerdown', 'input', 'change'])
  document.addEventListener(ev, (e) => {
    if ((e.target as Element).id !== 'gen') preview = null;
  }, true);

function blank(W: number, H: number) {
  return Array.from({ length: H }, () => Array<number | null>(W).fill(null));
}

// ---- drawing ------------------------------------------------------------------

function cellSize() {
  const avail = Math.min(canvas.parentElement!.clientWidth - 28, 720);
  return Math.max(8, Math.floor(avail / Math.max(w, h)));
}

function draw() {
  const cs = cellSize();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * cs * dpr;
  canvas.height = h * cs * dpr;
  canvas.style.width = `${w * cs}px`;
  canvas.style.height = `${h * cs}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w * cs, h * cs);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#f6f2fb' : '#fbf9fe';
      ctx.fillRect(x * cs, y * cs, cs, cs);
      const v = grid[y][x];
      if (v === null) continue;
      if (preview) {
        const pal = preview.pic.palette;
        drawCellSquare(ctx, pal[preview.pic.grid[y][x]!], x * cs + cs / 2, y * cs + cs / 2, cs);
        drawBead(ctx, pal[preview.gems[y * w + x]], x * cs + cs / 2, y * cs + cs / 2, cs * BEAD);
      } else drawBead(ctx, palette[v], x * cs + cs / 2, y * cs + cs / 2, cs * 0.86);
    }
}

function renderSwatches() {
  const box = $('swatches');
  box.textContent = '';
  palette.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'sw' + (i === selected ? ' on' : '');
    b.style.background = c;
    b.title = `${i}: ${c}`;
    const s = document.createElement('span');
    s.textContent = String(i);
    b.append(s);
    b.onclick = () => {
      selected = i;
      if (tool === 'erase') setTool('paint');
      ($('edit') as HTMLInputElement).value = c;
      renderSwatches();
    };
    box.append(b);
  });
  ($('edit') as HTMLInputElement).value = palette[selected] ?? '#ffffff';
  const close = closePairs(palette);
  $('colorwarn').textContent = close.length
    ? `Too similar (players may mix them up): ${close.map((c) => `${c.a} & ${c.b} (ΔE ${Math.round(c.distance)})`).join(', ')}. Aim for ΔE ${MIN_COLOR_DISTANCE}+.`
    : '';
}

function setTool(t: typeof tool) {
  tool = t;
  for (const n of ['paint', 'fill', 'erase']) $(`t-${n}`).classList.toggle('on', n === t);
}

// ---- painting --------------------------------------------------------------------

function cellAt(e: PointerEvent): [number, number] | null {
  const r = canvas.getBoundingClientRect();
  const cs = r.width / w;
  const x = Math.floor((e.clientX - r.left) / cs);
  const y = Math.floor((e.clientY - r.top) / cs);
  return x >= 0 && y >= 0 && x < w && y < h ? [x, y] : null;
}

function floodPaint(x: number, y: number, v: number | null) {
  const from = grid[y][x];
  if (from === v) return;
  const stack = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop()!;
    if (cx < 0 || cy < 0 || cx >= w || cy >= h || grid[cy][cx] !== from) continue;
    grid[cy][cx] = v;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
}

let painting = false;
function paint(e: PointerEvent) {
  const c = cellAt(e);
  if (!c) return;
  const v = tool === 'erase' || e.button === 2 ? null : selected;
  if (tool === 'fill') floodPaint(c[0], c[1], v);
  else grid[c[1]][c[0]] = v;
  draw();
}
canvas.addEventListener('pointerdown', (e) => {
  painting = true;
  canvas.setPointerCapture(e.pointerId);
  paint(e);
});
canvas.addEventListener('pointermove', (e) => painting && tool !== 'fill' && paint(e));
canvas.addEventListener('pointerup', () => (painting = false));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---- controls ---------------------------------------------------------------------

$('t-paint').onclick = () => setTool('paint');
$('t-fill').onclick = () => setTool('fill');
$('t-erase').onclick = () => setTool('erase');

$('resize').onclick = () => {
  const W = clamp(Number(($('w') as HTMLInputElement).value), 4, MAX_W);
  const H = clamp(Number(($('h') as HTMLInputElement).value), 4, MAX_H);
  grid = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => grid[y]?.[x] ?? null));
  w = W;
  h = H;
  draw();
};
$('clear').onclick = () => {
  grid = blank(w, h);
  draw();
};
$('add').onclick = () => {
  palette.push('#a0c4ff');
  selected = palette.length - 1;
  renderSwatches();
};
$('remove').onclick = () => {
  if (palette.length <= 1) return;
  palette.splice(selected, 1);
  grid = grid.map((r) => r.map((v) => (v === null || v === selected ? null : v > selected ? v - 1 : v)));
  selected = Math.max(0, selected - 1);
  renderSwatches();
  draw();
};
$('edit').addEventListener('input', (e) => {
  palette[selected] = (e.target as HTMLInputElement).value;
  renderSwatches();
  draw();
});

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, Math.round(n) || lo));
}

// ---- PNG ---------------------------------------------------------------------------

let image: HTMLImageElement | null = null;
$('file').addEventListener('change', (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = () => {
    image = img;
    runQuantize();
  };
  img.src = url;
});
$('quant').onclick = () => runQuantize();

function runQuantize() {
  if (!image) return alert('Choose an image first.');
  const max = clamp(Number(($('max') as HTMLInputElement).value), 8, MAX_H);
  const k = clamp(Number(($('k') as HTMLInputElement).value), 2, 16);
  const scale = Math.min(1, max / image.height, Math.min(max, MAX_W) / image.width);
  const W = Math.max(1, Math.round(image.width * scale));
  const H = Math.max(1, Math.round(image.height * scale));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const cx = c.getContext('2d', { willReadFrequently: true })!;
  cx.imageSmoothingEnabled = !($('nearest') as HTMLInputElement).checked;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(image, 0, 0, W, H);
  const q = quantize(cx.getImageData(0, 0, W, H).data, W, H, k);
  w = W;
  h = H;
  ($('w') as HTMLInputElement).value = String(W);
  ($('h') as HTMLInputElement).value = String(H);
  palette = q.palette.length ? q.palette : ['#ff8fb8'];
  grid = q.grid;
  selected = 0;
  renderSwatches();
  draw();
}

// ---- JSON ------------------------------------------------------------------------------

function picture(): LevelPicture {
  // Drop unused colors so every palette entry is in the picture.
  const used = [...new Set(grid.flat().filter((v): v is number => v !== null))].sort((a, b) => a - b);
  const remap = new Map(used.map((old, i) => [old, i]));
  return {
    id: ($('pid') as HTMLInputElement).value.trim() || 'picture',
    name: ($('name') as HTMLInputElement).value.trim() || 'Picture',
    palette: used.map((i) => palette[i]),
    grid: grid.map((r) => r.map((v) => (v === null ? null : remap.get(v)!))),
  };
}

function toJson(p: LevelPicture) {
  return (
    JSON.stringify(p)
      .replace(/\],\[/g, '],\n    [')
      .replace('"grid":[[', '"grid":[\n    [') + '\n'
  );
}

$('export').onclick = () => (($('json') as HTMLTextAreaElement).value = toJson(picture()));
$('copy').onclick = () => {
  const t = $('json') as HTMLTextAreaElement;
  if (!t.value) t.value = toJson(picture());
  void navigator.clipboard?.writeText(t.value);
};
$('download').onclick = () => {
  const p = picture();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toJson(p)], { type: 'application/json' }));
  a.download = `${p.id}.json`;
  a.click();
};
$('import').onclick = () => {
  try {
    const p = JSON.parse(($('json') as HTMLTextAreaElement).value) as LevelPicture;
    if (!Array.isArray(p.grid) || !Array.isArray(p.palette)) throw new Error('needs palette and grid');
    palette = p.palette.slice();
    grid = p.grid.map((r) => r.slice());
    h = grid.length;
    w = Math.max(...grid.map((r) => r.length));
    grid = grid.map((r) => Array.from({ length: w }, (_, x) => r[x] ?? null));
    ($('name') as HTMLInputElement).value = p.name ?? '';
    ($('pid') as HTMLInputElement).value = p.id ?? '';
    ($('w') as HTMLInputElement).value = String(w);
    ($('h') as HTMLInputElement).value = String(h);
    selected = 0;
    renderSwatches();
    draw();
  } catch (err) {
    alert(`Could not read JSON: ${(err as Error).message}`);
  }
};

// ---- level check ---------------------------------------------------------------------

$('gen').onclick = () => {
  const p = picture();
  if (!p.palette.length) return;
  try {
    const board = buildBoard(p);
    const counts = colorCounts(board);
    const big = overHalfColor(board);
    const close = closePairs(p.palette);
    const lines = [`${board.size} gems, ${p.palette.length} colors, largest color ${Math.round((100 * Math.max(...counts)) / board.size)}%`];
    if (big >= 0) lines.push(`✗ Color ${big} covers more than half the picture: no start can put every gem in a wrong cell. Use less of it.`);
    else lines.push('✓ No color covers more than half');
    lines.push(close.length ? `✗ ${close.length} color pair(s) too similar` : `✓ Colors are distinct (ΔE ${MIN_COLOR_DISTANCE}+)`);
    if (counts.some((n) => n === 0)) lines.push('• Some palette colors are unused');
    const start = scramble(board, Math.floor(Math.random() * 1e6));
    lines.push(isValidStart(board, start) ? '✓ Scrambled start is valid (preview on the grid)' : '✗ Could not scramble this picture');
    preview = isValidStart(board, start) ? { pic: p, gems: start } : null;
    $('stats').textContent = lines.join('\n');
    draw();
  } catch (err) {
    $('stats').textContent = String(err);
  }
};

window.addEventListener('resize', draw);
renderSwatches();
draw();
