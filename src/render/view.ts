// Draws the level on one canvas and plays back moves as animations. It never
// decides outcomes: the state is already updated when an event arrives.

import { TRAY_SIZE } from '../core/constants.ts';
import type { Board, Origin, PuzzleEvent, PuzzleState, Selection } from '../core/types.ts';
import { Camera } from './camera.ts';
import { BEAD, sparkle, sprite } from './gems.ts';
import { onThemeChange, theme } from './theme.ts';
import { computeLayout, inRect, TRAY_COLS, W, type Layout } from './layout.ts';

export interface ViewHooks {
  /** A gem landed in the picture; step counts up through one move's gems. */
  onLand(step: number): void;
  /** The last gem of a color just landed (not on the picture's final move). */
  onColorDone(): void;
  onRevealDone(): void;
  /** The camera changed; `fit` is true when the whole picture is in view. */
  onZoom(fit: boolean): void;
}

type Dest = { kind: 'cell'; cell: number } | { kind: 'slot'; slot: number };

interface Flight {
  color: number;
  to: Dest;
  fx: number;
  fy: number;
  fd: number;
  start: number;
  dur: number;
  step: number;
  /** Lifted gems settling back down: short, no arc, no sound. */
  settle: boolean;
  last: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t0: number;
  life: number;
  r: number;
  color: string;
}

const BOUNCE_MS = 240;
const LIFT_MS = 140;
/** A gem sitting in its right cell is drawn a little bigger: snug and done. */
const SNUG = 0.8;
const FONT = 'ui-rounded, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export class GameView {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hooks: ViewHooks;
  layout!: Layout;
  camera!: Camera;
  board!: Board;
  state!: PuzzleState;
  private sel: Selection | null = null;
  private selT0 = 0;
  private liftedCells = new Set<number>();
  private liftedSlots = new Set<number>();

  private dpr = 1;
  private k = 1;
  private layer = document.createElement('canvas');
  private lctx = this.layer.getContext('2d')!;
  private layerValid = false;
  private camKey = '';

  private pendingCells = new Set<number>();
  private pendingSlots = new Set<number>();
  private bounces = new Map<number, number>();
  private flights: Flight[] = [];
  private particles: Particle[] = [];
  private timers: { at: number; fn: (now: number) => void }[] = [];
  private reveal: { t0: number; dur: number; done: boolean } | null = null;
  private hint: { text: string; t0: number; color?: number } | null = null;
  /** Color-complete ripples: each cell of the color pops in turn, nearest the last gem first. */
  private waves: { color: number; t0: number; cells: number[]; delays: number[]; sparkled: Set<number> }[] = [];
  private revealAt = 0;
  private fadeIn = 0;

  private palCache: string[] = [];
  private palKey = '';
  private raf = 0;
  private paused = false;
  reduced = false;

  constructor(canvas: HTMLCanvasElement, hooks: ViewHooks) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.ctx = canvas.getContext('2d')!;
    onThemeChange(() => {
      this.palKey = '';
      this.layerValid = false;
      this.request();
    });
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = mq.matches;
    mq.addEventListener?.('change', () => (this.reduced = mq.matches));
  }

  // ---- setup -------------------------------------------------------------------

  resize(availW: number, availH: number, dpr: number) {
    this.dpr = Math.min(3, dpr || 1);
    this.layout = computeLayout(availW, availH);
    this.k = this.layout.s * this.dpr;
    this.canvas.width = Math.round(W * this.k);
    this.canvas.height = Math.round(this.layout.H * this.k);
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${this.layout.H}px`;
    const pic = this.layout.picture;
    this.layer.width = Math.max(1, Math.round(pic.w * this.k));
    this.layer.height = Math.max(1, Math.round(pic.h * this.k));
    this.camera?.setView(pic);
    this.layerValid = false;
    this.request();
  }

  setLevel(board: Board, state: PuzzleState) {
    this.board = board;
    this.state = state;
    this.camera = new Camera(board.w, board.h, this.layout.picture);
    this.camKey = '';
    this.fadeIn = this.reduced ? 0 : performance.now();
    this.snap();
  }

  /** Drop all animations and show the state as it is (after undo, restart, load). */
  snap() {
    this.flights = [];
    this.pendingCells.clear();
    this.pendingSlots.clear();
    this.bounces.clear();
    this.particles = [];
    this.timers = [];
    this.waves = [];
    this.reveal = null;
    this.revealAt = 0;
    this.setSelection(null);
    this.layerValid = false;
    this.request();
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (!p) this.request();
  }

  request() {
    if (!this.raf && !this.paused && this.layout && this.state) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  showHint(text: string) {
    this.hint = { text, t0: performance.now() };
    this.request();
  }

  /** True during the end-of-level reveal, when taps are ignored. */
  get revealing(): boolean {
    return !!this.reveal || this.revealAt > 0;
  }

  /** Land every gem still in the air at once, before the next move starts. */
  flush() {
    if (!this.flights.length) return;
    for (const f of this.flights) {
      if (f.to.kind === 'cell') this.pendingCells.delete(f.to.cell);
      else this.pendingSlots.delete(f.to.slot);
    }
    this.flights = [];
    this.bounces.clear();
    this.layerValid = false;
    this.request();
  }

  // ---- selection -------------------------------------------------------------------

  /**
   * Show these gems lifted (or none). Cells under lifted gems show their empty
   * cell. `still` keeps gems that were already up from rising again.
   */
  setSelection(sel: Selection | null, still = false) {
    const before = [...this.liftedCells];
    this.sel = sel;
    if (!still) this.selT0 = performance.now();
    this.liftedCells = new Set(sel?.source === 'board' ? sel.cells : []);
    this.liftedSlots = new Set(sel?.source === 'tray' ? sel.slots : []);
    for (const c of before) this.updateCell(c);
    for (const c of this.liftedCells) this.updateCell(c);
    this.request();
  }

  /** Lifted gems drop back into place (a cancel, or switching to another group). */
  settle(sel: Selection) {
    const now = performance.now();
    if (sel.source === 'board') {
      const lift = this.liftedOffset(now);
      this.setSelection(null);
      for (const cell of sel.cells) this.addSettle(cell, lift, now);
    } else this.setSelection(null);
  }

  /** The picture's colors as drawn in the current theme. */
  private get pal(): string[] {
    const key = theme().name + this.board.palette.join();
    if (key !== this.palKey) {
      this.palKey = key;
      this.palCache = this.board.palette.map((c) => theme().tint(c));
    }
    return this.palCache;
  }

  // ---- geometry ------------------------------------------------------------------------

  private cellPos(cell: number): { x: number; y: number } {
    return this.camera.toScreen((cell % this.board.w) + 0.5, Math.floor(cell / this.board.w) + 0.5);
  }

  private slotPos(i: number): { x: number; y: number } {
    const { tray, slot } = this.layout;
    return { x: tray.x + 6 + slot * ((i % TRAY_COLS) + 0.5), y: tray.y + 6 + slot * (Math.floor(i / TRAY_COLS) + 0.5) };
  }

  private slotBead(): number {
    return this.layout.slot * 0.8;
  }

  private liftAmount(now: number): number {
    const t = Math.min(1, (now - this.selT0) / LIFT_MS);
    return 1 - (1 - t) ** 3;
  }

  private liftedOffset(now: number): number {
    return this.liftAmount(now) * Math.min(this.camera.cell * 0.3, 9);
  }

  private gemSize(cell: number): number {
    return this.camera.cell * (this.state.gems[cell] === this.board.target[cell] ? SNUG : BEAD);
  }

  /** The picture cell at logical (x, y), or -1. The whole cell counts, not just the gem. */
  hitCell(x: number, y: number): number {
    if (!inRect(this.layout.picture, x, y)) return -1;
    const p = this.camera.toPicture(x, y);
    const cx = Math.floor(p.x);
    const cy = Math.floor(p.y);
    if (cx < 0 || cy < 0 || cx >= this.board.w || cy >= this.board.h) return -1;
    const c = cy * this.board.w + cx;
    return this.board.target[c] >= 0 ? c : -1;
  }

  /** The tray slot under (x, y), or -1 when outside the tray. */
  hitTray(x: number, y: number): number {
    const { tray, slot } = this.layout;
    if (!inRect(tray, x, y)) return -1;
    const col = Math.min(TRAY_COLS - 1, Math.max(0, Math.floor((x - tray.x - 6) / slot)));
    const row = Math.max(0, Math.floor((y - tray.y - 6) / slot));
    return Math.min(TRAY_SIZE - 1, row * TRAY_COLS + col);
  }

  inPicture(x: number, y: number): boolean {
    return inRect(this.layout.picture, x, y);
  }

  // ---- events → animations --------------------------------------------------------------

  /**
   * Play a move. Call while the selection that made it is still shown;
   * `keep` is what stays lifted afterwards.
   */
  play(e: PuzzleEvent, keep: Selection | null) {
    const now = performance.now();
    const lift = this.liftedOffset(now);
    const movers: Origin[] = e.type === 'drop' ? e.from : e.from.map((cell) => ({ kind: 'cell', cell }));
    const n = movers.length;
    // Gems stream in one after another, the whole move taking about 0.4–1.6 s.
    const stagger = this.reduced ? 0 : Math.max(14, Math.min(70, 1200 / Math.max(1, n)));
    this.setSelection(keep, true);
    let lastLand = now;
    movers.forEach((o, i) => {
      const to: Dest = e.type === 'drop' ? { kind: 'cell', cell: e.to[i] } : { kind: 'slot', slot: e.slots[i] };
      const f = this.makeFlight(e.color, this.originPos(o, lift), to, now + i * stagger, i, false);
      f.last = i === n - 1;
      this.flights.push(f);
      if (to.kind === 'cell') {
        this.pendingCells.add(to.cell);
        this.updateCell(to.cell);
      } else this.pendingSlots.add(to.slot);
      lastLand = Math.max(lastLand, f.start + f.dur);
    });
    if (e.type === 'drop' && e.solved) {
      this.revealAt = lastLand + 250;
      this.at(this.revealAt, (t) => this.startReveal(t));
    } else if (e.type === 'drop' && e.colorDone) {
      const from = e.to[e.to.length - 1];
      this.at(lastLand + 60, (t) => this.startWave(e.color, from, t));
    }
    this.request();
  }

  private originPos(o: Origin, lift: number): { x: number; y: number; d: number } {
    if (o.kind === 'cell') {
      const p = this.cellPos(o.cell);
      return { x: p.x, y: p.y - lift, d: this.camera.cell * BEAD * 1.1 };
    }
    const p = this.slotPos(o.slot);
    return { x: p.x, y: p.y - 5, d: this.slotBead() * 1.1 };
  }

  private makeFlight(color: number, from: { x: number; y: number; d: number }, to: Dest, start: number, step: number, settle: boolean): Flight {
    const dest = to.kind === 'cell' ? this.cellPos(to.cell) : this.slotPos(to.slot);
    const dist = Math.hypot(dest.x - from.x, dest.y - from.y);
    const dur = settle ? 150 : this.reduced ? 120 : Math.min(520, 240 + dist * 0.45);
    return { color, to, fx: from.x, fy: from.y, fd: from.d, start, dur, step, settle, last: false };
  }

  private addSettle(cell: number, lift: number, now: number) {
    const color = this.state.gems[cell];
    if (color < 0) return;
    this.flights.push(this.makeFlight(color, this.originPos({ kind: 'cell', cell }, lift), { kind: 'cell', cell }, now, 0, true));
    this.pendingCells.add(cell);
    this.updateCell(cell);
  }

  private at(time: number, fn: (now: number) => void) {
    this.timers.push({ at: time, fn });
  }

  private startWave(color: number, from: number, now: number) {
    this.hooks.onColorDone();
    this.hint = { text: 'Color complete!', t0: now, color };
    if (this.reduced) return;
    const { board } = this;
    const fx = from % board.w;
    const fy = Math.floor(from / board.w);
    const cells: number[] = [];
    const dist: number[] = [];
    for (let c = 0; c < board.target.length; c++) {
      if (board.target[c] !== color) continue;
      cells.push(c);
      dist.push(Math.hypot((c % board.w) - fx, Math.floor(c / board.w) - fy));
    }
    // The ripple crosses the whole color in at most 0.7 s.
    const step = Math.min(45, 700 / Math.max(1, ...dist));
    this.waves.push({ color, t0: now, cells, delays: dist.map((d) => d * step), sparkled: new Set() });
  }

  private drawWaves(now: number): boolean {
    if (!this.waves.length) return false;
    const { ctx } = this;
    const pal = this.pal;
    const cs = this.camera.cell;
    const v = this.camera.visibleCells();
    const DUR = 520;
    this.waves = this.waves.filter((w) => now - w.t0 < Math.max(...w.delays) + DUR);
    for (const w of this.waves) {
      const img = sprite('bead', pal[w.color], cs * SNUG * 1.3 * this.k);
      w.cells.forEach((cell, i) => {
        const t = (now - w.t0 - w.delays[i]) / DUR;
        if (t <= 0 || t >= 1) return;
        const x = cell % this.board.w;
        const y = Math.floor(cell / this.board.w);
        if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) return;
        const p = this.cellPos(cell);
        const pop = Math.sin(Math.PI * t);
        // A soft glow behind, then the bead swells up and settles back.
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cs * 0.75);
        g.addColorStop(0, `rgba(255,255,255,${0.75 * pop * theme().glow})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x - cs, p.y - cs, cs * 2, cs * 2);
        const d = cs * SNUG * (1 + 0.3 * pop);
        ctx.drawImage(img, p.x - d / 2, p.y - d / 2, d, d);
        if (t > 0.3 && i % 3 === 0 && !w.sparkled.has(cell)) {
          w.sparkled.add(cell);
          this.burst(p.x, p.y, 2, undefined, 0.6);
        }
      });
    }
    return this.waves.length > 0;
  }

  private startReveal(now: number) {
    this.revealAt = 0;
    if (this.reduced) {
      this.reveal = { t0: now, dur: 300, done: false };
      return;
    }
    this.camera.reset(now, 450);
    this.reveal = { t0: now + 300, dur: 1700, done: false };
  }

  resetZoom() {
    this.camera.reset(performance.now(), this.reduced ? 0 : 280);
    this.request();
  }

  private burst(x: number, y: number, n: number, color = theme().spark, speed = 1) {
    if (this.reduced) return;
    const now = performance.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (30 + Math.random() * 90) * speed;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30 * speed, t0: now, life: 380 + Math.random() * 400, r: 3 + Math.random() * 4, color });
    }
  }

  // ---- frame -------------------------------------------------------------------------------

  private frame(now: number) {
    this.raf = 0;
    if (this.paused) return;
    let busy = false;

    if (this.camera.update(now)) busy = true;
    const key = `${this.camera.z.toFixed(4)},${this.camera.cx.toFixed(3)},${this.camera.cy.toFixed(3)}`;
    if (key !== this.camKey) {
      this.camKey = key;
      this.layerValid = false;
      this.hooks.onZoom(this.camera.isFit);
    }

    if (this.timers.length) {
      const due = this.timers.filter((t) => t.at <= now);
      this.timers = this.timers.filter((t) => t.at > now);
      for (const t of due) t.fn(now);
      busy = true;
    }

    const ctx = this.ctx;
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
    ctx.clearRect(0, 0, W, this.layout.H);
    const fade = this.fadeIn ? Math.min(1, (now - this.fadeIn) / 500) : 1;
    if (fade < 1) busy = true;
    else this.fadeIn = 0;
    ctx.globalAlpha = fade;
    busy = this.drawPicture(now) || busy;
    ctx.globalAlpha = 1;
    busy = this.drawLabel(now) || busy;
    busy = this.drawTray(now) || busy;
    busy = this.drawFlights(now) || busy;
    busy = this.drawParticles(now) || busy;
    if (this.sel && !this.reduced) busy = true; // lifted gems bob gently

    if (busy) this.request();
  }

  // ---- picture ---------------------------------------------------------------------------

  private showsGem(cell: number): boolean {
    return this.state.gems[cell] >= 0 && !this.pendingCells.has(cell) && !this.liftedCells.has(cell) && !this.bounces.has(cell);
  }

  private drawCell(ctx: CanvasRenderingContext2D, cell: number) {
    const t = this.board.target[cell];
    if (t < 0) return;
    const cs = this.camera.cell;
    const p = this.cellPos(cell);
    const pal = this.pal;
    if (!this.showsGem(cell)) {
      ctx.drawImage(sprite('empty', pal[t], cs * this.k), p.x - cs / 2, p.y - cs / 2, cs, cs);
      return;
    }
    ctx.drawImage(sprite('cell', pal[t], cs * this.k), p.x - cs / 2, p.y - cs / 2, cs, cs);
    const d = this.gemSize(cell);
    ctx.drawImage(sprite('bead', pal[this.state.gems[cell]], d * this.k), p.x - d / 2, p.y - d / 2, d, d);
  }

  private renderLayer() {
    const pic = this.layout.picture;
    const l = this.lctx;
    l.setTransform(this.k, 0, 0, this.k, -pic.x * this.k, -pic.y * this.k);
    l.clearRect(pic.x, pic.y, pic.w, pic.h);
    const v = this.camera.visibleCells();
    for (let y = v.y0; y <= v.y1; y++) for (let x = v.x0; x <= v.x1; x++) this.drawCell(l, y * this.board.w + x);
    this.layerValid = true;
  }

  updateCell(cell: number) {
    if (!this.layerValid || !this.camera) return;
    const cs = this.camera.cell;
    const p = this.cellPos(cell);
    const pic = this.layout.picture;
    const l = this.lctx;
    l.save();
    l.beginPath();
    l.rect(pic.x, pic.y, pic.w, pic.h);
    l.clip();
    l.clearRect(p.x - cs / 2, p.y - cs / 2, cs, cs);
    this.drawCell(l, cell);
    l.restore();
    this.request();
  }

  private drawPicture(now: number): boolean {
    const ctx = this.ctx;
    const pic = this.layout.picture;
    let busy = false;
    ctx.beginPath();
    ctx.roundRect(pic.x, pic.y, pic.w, pic.h, 18);
    ctx.fillStyle = theme().panelCss;
    ctx.fill();

    if (!this.layerValid) this.renderLayer();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pic.x, pic.y, pic.w, pic.h, 18);
    ctx.clip();
    ctx.drawImage(this.layer, pic.x, pic.y, pic.w, pic.h);

    const pal = this.pal;
    for (const [cell, t0] of this.bounces) {
      const t = (now - t0) / BOUNCE_MS;
      if (t >= 1) {
        this.bounces.delete(cell);
        this.updateCell(cell);
        continue;
      }
      busy = true;
      const g = this.state.gems[cell];
      if (g < 0) continue;
      const p = this.cellPos(cell);
      const d = this.gemSize(cell) * (1 + 0.3 * Math.sin(Math.PI * t) * (1 - t));
      ctx.drawImage(sprite('bead', pal[g], d * this.k), p.x - d / 2, p.y - d / 2, d, d);
    }

    busy = this.drawWaves(now) || busy;

    // Lifted gems hover above their cells with a soft shadow.
    if (this.sel?.source === 'board') {
      const cs = this.camera.cell;
      const amt = this.liftAmount(now);
      const lift = this.liftedOffset(now);
      const d = cs * BEAD * (1 + 0.12 * amt);
      const img = sprite('bead', pal[this.sel.color], d * this.k);
      ctx.fillStyle = `rgba(${theme().shadow},0.25)`;
      for (const cell of this.sel.cells) {
        const p = this.cellPos(cell);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + d * 0.15, d * 0.4, d * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      this.sel.cells.forEach((cell, i) => {
        const p = this.cellPos(cell);
        const bob = this.reduced ? 0 : Math.sin(now / 260 + i * 0.35) * lift * 0.15;
        ctx.drawImage(img, p.x - d / 2, p.y - lift + bob - d / 2, d, d);
      });
      if (amt < 1) busy = true;
    }

    busy = this.drawReveal(now) || busy;
    ctx.restore();
    return busy;
  }

  private drawReveal(now: number): boolean {
    const r = this.reveal;
    if (!r) return false;
    const t = (now - r.t0) / r.dur;
    if (t < 0) return true;
    if (t >= 1) {
      if (!r.done) {
        r.done = true;
        this.reveal = null;
        this.hooks.onRevealDone();
      }
      return false;
    }
    if (this.reduced) return true;
    const { ctx, board } = this;
    const cs = this.camera.cell;
    const front = t * 1.5 - 0.25;
    const v = this.camera.visibleCells();
    for (let y = v.y0; y <= v.y1; y++)
      for (let x = v.x0; x <= v.x1; x++) {
        if (board.target[y * board.w + x] < 0) continue;
        const b = Math.max(0, 1 - Math.abs(front - (x + y) / (board.w + board.h)) * 7);
        if (b <= 0) continue;
        ctx.fillStyle = `rgba(255,255,255,${b * 0.55 * theme().glow})`;
        const p = this.camera.toScreen(x + 0.5, y + 0.5);
        ctx.fillRect(p.x - cs / 2, p.y - cs / 2, cs, cs);
      }
    if (Math.random() < 0.5) {
      const cell = Math.floor(Math.random() * board.w * board.h);
      if (board.target[cell] >= 0) {
        const p = this.cellPos(cell);
        this.burst(p.x, p.y, 3);
      }
    }
    return true;
  }

  // ---- label & tray ----------------------------------------------------------------------

  private drawLabel(now: number): boolean {
    const { ctx, layout, state, board } = this;
    const y = layout.label.y + layout.label.h / 2;
    ctx.textBaseline = 'middle';
    if (this.hint) {
      const color = this.hint.color;
      const t = (now - this.hint.t0) / (color === undefined ? 1600 : 2000);
      if (t < 1) {
        const a = Math.min(1, (1 - t) * 4);
        ctx.font = `700 16px ${FONT}`;
        const mid = layout.label.x + layout.label.w / 2;
        if (color === undefined) {
          ctx.fillStyle = `rgba(${theme().hint},${a})`;
          ctx.textAlign = 'center';
          ctx.fillText(this.hint.text, mid, y);
        } else {
          // The finished color's bead, popping in, then the message.
          const d = 22 * (1 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 5)));
          const left = mid - (ctx.measureText(this.hint.text).width + 30) / 2;
          ctx.globalAlpha = a;
          ctx.drawImage(sprite('bead', this.pal[color], d * this.k), left + 11 - d / 2, y - d / 2, d, d);
          ctx.fillStyle = theme().cheer;
          ctx.textAlign = 'left';
          ctx.fillText(this.hint.text, left + 30, y);
          ctx.globalAlpha = 1;
        }
        return true;
      }
      this.hint = null;
    }
    let placed = 0;
    for (let c = 0; c < board.target.length; c++) if (board.target[c] >= 0 && state.gems[c] === board.target[c]) placed++;
    ctx.fillStyle = theme().label;
    ctx.font = `600 16px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Tray ${state.tray.length}/${TRAY_SIZE}`, layout.label.x + 4, y);
    ctx.textAlign = 'right';
    ctx.fillText(`${placed} / ${board.size} placed`, layout.label.x + layout.label.w - 4, y);
    return false;
  }

  private drawTray(now: number): boolean {
    const { ctx, state } = this;
    const { tray } = this.layout;
    const full = state.tray.length >= TRAY_SIZE;
    const target = this.sel?.source === 'board';
    ctx.beginPath();
    ctx.roundRect(tray.x, tray.y, tray.w, tray.h, 16);
    const th = theme();
    ctx.fillStyle = target && full ? th.trayFull : target ? th.trayOpen : th.panelCss;
    ctx.fill();
    if (target && !full) {
      // Gems are lifted: the tray is a place they can go.
      ctx.strokeStyle = th.trayDash;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const d = this.slotBead();
    ctx.fillStyle = th.slot;
    for (let i = 0; i < TRAY_SIZE; i++) {
      const p = this.slotPos(i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, d * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const pal = this.pal;
    const amt = this.sel?.source === 'tray' ? this.liftAmount(now) : 0;
    state.tray.forEach((g, i) => {
      if (this.pendingSlots.has(i)) return;
      const p = this.slotPos(i);
      const up = this.liftedSlots.has(i) ? amt : 0;
      const dd = d * (1 + 0.12 * up);
      if (up) {
        ctx.fillStyle = `rgba(${th.shadow},0.22)`;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + dd * 0.2, dd * 0.4, dd * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.drawImage(sprite('bead', pal[g], dd * this.k), p.x - dd / 2, p.y - dd / 2 - up * 5, dd, dd);
    });
    return amt > 0 && amt < 1;
  }

  // ---- flights & particles -----------------------------------------------------------------

  private flightDest(f: Flight): { x: number; y: number; d: number } {
    if (f.to.kind === 'cell') return { ...this.cellPos(f.to.cell), d: this.gemSize(f.to.cell) };
    return { ...this.slotPos(f.to.slot), d: this.slotBead() };
  }

  private drawFlights(now: number): boolean {
    const { ctx } = this;
    const keep: Flight[] = [];
    let lead: { x: number; y: number } | null = null;
    for (const f of this.flights) {
      const dest = this.flightDest(f);
      const t = (now - f.start) / f.dur;
      if (t >= 1) {
        this.land(f, dest, now);
        continue;
      }
      keep.push(f);
      if (t <= 0) {
        // Waiting its turn: still hovering where it was lifted.
        ctx.drawImage(sprite('bead', this.pal[f.color], f.fd * this.k), f.fx - f.fd / 2, f.fy - f.fd / 2, f.fd, f.fd);
        continue;
      }
      const e = f.settle ? 1 - (1 - t) ** 2 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      const arc = f.settle || this.reduced ? 0 : 0.18;
      const dist = Math.hypot(dest.x - f.fx, dest.y - f.fy);
      const cx = (f.fx + dest.x) / 2;
      const cy = (f.fy + dest.y) / 2 - dist * arc;
      const x = (1 - e) * (1 - e) * f.fx + 2 * (1 - e) * e * cx + e * e * dest.x;
      const y = (1 - e) * (1 - e) * f.fy + 2 * (1 - e) * e * cy + e * e * dest.y;
      const d = f.fd + (dest.d - f.fd) * e;
      ctx.drawImage(sprite('bead', this.pal[f.color], Math.max(d, f.fd) * this.k), x - d / 2, y - d / 2, d, d);
      if (!f.settle) lead = { x, y };
    }
    // A twinkle rides the front of the stream.
    if (lead && !this.reduced) {
      const r = 5 + Math.sin(now / 50) * 1.5;
      sparkle(ctx, lead.x, lead.y, r * 1.6, theme().spark);
      sparkle(ctx, lead.x, lead.y, r * 0.7, theme().sparkCore);
    }
    // Gems that landed this frame were not drawn yet (the tray and picture
    // are drawn first), so always draw one more frame after a landing.
    const landed = keep.length < this.flights.length;
    this.flights = keep;
    return keep.length > 0 || landed;
  }

  private land(f: Flight, dest: { x: number; y: number }, now: number) {
    if (f.to.kind === 'slot') {
      this.pendingSlots.delete(f.to.slot);
      return;
    }
    const cell = f.to.cell;
    this.pendingCells.delete(cell);
    if (!f.settle && !this.reduced) {
      this.bounces.set(cell, now);
      this.burst(dest.x, dest.y, f.last ? 10 : 2, undefined, f.last ? 1 : 0.5);
    }
    this.updateCell(cell);
    if (!f.settle) this.hooks.onLand(f.step);
  }

  private drawParticles(now: number): boolean {
    if (!this.particles.length) return false;
    const { ctx } = this;
    this.particles = this.particles.filter((p) => now - p.t0 < p.life);
    for (const p of this.particles) {
      const t = (now - p.t0) / 1000;
      const k = (now - p.t0) / p.life;
      const x = p.x + p.vx * t;
      const y = p.y + p.vy * t + 60 * t * t;
      ctx.globalAlpha = 1 - k;
      sparkle(ctx, x, y, p.r * (1 - k * 0.5), p.color);
      sparkle(ctx, x, y, p.r * 0.45 * (1 - k * 0.5), theme().sparkCore);
    }
    ctx.globalAlpha = 1;
    return this.particles.length > 0;
  }
}
