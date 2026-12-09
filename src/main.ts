import './styles.css';
import { canDrop, deserialize, drop, isMisplaced, isSolved, leftover, lift, liftTray, newPuzzle, park, serialize, undo } from './core/puzzle.ts';
import { EMPTY, type PuzzleState, type Selection } from './core/types.ts';
import { getLevel, LEVELS, type Level } from './levels/catalog.ts';
import { GameView } from './render/view.ts';
import { computeScale, W } from './render/layout.ts';
import { PointerInput } from './input/pointer.ts';
import { chime, colorDoneChime, completeChime, isMuted, setMuted, setQuiet, unlockAudio } from './audio/chimes.ts';
import { setTheme, theme, type ThemeName } from './render/theme.ts';
import { loadSave, writeSave } from './storage/save.ts';
import { drawThumb, type CardStatus } from './ui/gallery.ts';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const safe = $('#safe');
const stage = $('#stage');
const gallery = $('#gallery');
const game = $('#game');
const cards = $('#cards');
const canvas = $<HTMLCanvasElement>('#board');
const overlay = $('#overlay');
const fitBtn = $<HTMLButtonElement>('#b-fit');

// ---- state ------------------------------------------------------------------

const save = loadSave();
setMuted(save.muted);

let levelIndex = -1;
let level: Level | null = null;
let state: PuzzleState | null = null;
/** The group hovering right now, if any. Not part of the saved state. */
let sel: Selection | null = null;
let scale = 1;

const view = new GameView(canvas, {
  onLand: (step) => chime(step),
  onColorDone: () => colorDoneChime(),
  onRevealDone: () => showComplete(),
  onZoom: (fit) => (fitBtn.hidden = fit),
});

new PointerInput(canvas, view, onTap);

// ---- layout ---------------------------------------------------------------------

function layoutStage() {
  const r = safe.getBoundingClientRect();
  if (r.width < 10 || r.height < 10) return;
  const { s, H } = computeScale(r.width, r.height);
  scale = s;
  stage.style.height = `${H}px`;
  stage.style.transform = `translate(${Math.round((r.width - W * s) / 2)}px, 0) scale(${s})`;
  view.resize(r.width, r.height, window.devicePixelRatio || 1);
  const pic = view.layout.picture;
  fitBtn.style.top = `${pic.y + pic.h - 52}px`;
  if (!gallery.hidden) renderGallery();
}

let resizeQueued = false;
function queueLayout() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    layoutStage();
  });
}
window.addEventListener('resize', queueLayout);
window.visualViewport?.addEventListener('resize', queueLayout);
window.addEventListener('orientationchange', queueLayout);

// ---- persistence ---------------------------------------------------------------

let saveTimer = 0;
function persist(now = false) {
  if (level && state) {
    const id = level.picture.id;
    if (isSolved(level.board, state) || state.moves === 0) delete save.progress[id];
    else save.progress[id] = serialize(state);
  }
  save.current = gallery.hidden ? levelIndex : -1;
  save.muted = isMuted();
  clearTimeout(saveTimer);
  if (now) writeSave(save);
  else saveTimer = window.setTimeout(() => writeSave(save), 400);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    persist(true);
    view.setPaused(true);
  } else view.setPaused(game.hidden !== false);
});
window.addEventListener('pagehide', () => persist(true));

// ---- game screen ---------------------------------------------------------------

function loadState(lvl: Level): PuzzleState {
  const saved = save.progress[lvl.picture.id];
  if (saved) {
    try {
      const s = deserialize(saved);
      if (s.gems.length === lvl.board.w * lvl.board.h) return s;
    } catch {
      /* fall through to a fresh start */
    }
  }
  return newPuzzle(lvl.board, lvl.start);
}

function openLevel(i: number) {
  levelIndex = i;
  level = getLevel(i);
  state = loadState(level);
  sel = null;
  $('#t-level').textContent = `Picture ${i + 1}`;
  $('#t-name').textContent = level.picture.name;
  gallery.hidden = true;
  game.hidden = false;
  fitBtn.hidden = true;
  hideOverlay();
  view.setLevel(level.board, state);
  view.setPaused(document.hidden);
  updateButtons();
  persist(true);
}

function setSel(next: Selection | null) {
  if (sel) view.settle(sel);
  sel = next;
  if (next) view.setSelection(next);
}

function onTap(x: number, y: number) {
  unlockAudio();
  if (!level || !state || !overlay.hidden || view.revealing || isSolved(level.board, state)) return;
  const cell = view.hitCell(x, y);
  if (cell >= 0) return tapCell(cell);
  const slot = view.hitTray(x, y);
  if (slot >= 0) return tapTray(slot);
}

function tapCell(cell: number) {
  const { board } = level!;
  const s = state!;
  if (sel) {
    if (s.gems[cell] === EMPTY) {
      // Only an empty cell that needs the lifted color takes them.
      if (!canDrop(board, s, sel, cell)) return;
      view.flush();
      const e = drop(board, s, sel, cell)!;
      // Gems that did not fit stay lifted, for another spot of the same color.
      sel = leftover(e);
      view.play(e, sel);
      if (e.type === 'drop' && e.solved && !save.completed.includes(level!.picture.id)) save.completed.push(level!.picture.id);
      afterMove(e.type === 'drop' && e.solved);
      return;
    }
    if (sel.source === 'board' && sel.cells.includes(cell)) return setSel(null); // put them back
  }
  if (!isMisplaced(board, s, cell)) return; // locked or empty: nothing happens
  view.flush();
  setSel(lift(board, s, cell));
}

function tapTray(slot: number) {
  const s = state!;
  const tapped = s.tray[slot];
  // Tapping a tray gem always selects it, just like tapping a gem on the
  // board; only an empty slot parks the lifted board gems.
  if (sel?.source === 'board' && tapped === undefined) {
    view.flush();
    const e = park(s, sel);
    if (!e) {
      view.showHint('The tray is full');
      return;
    }
    sel = leftover(e);
    view.play(e, sel);
    afterMove(false);
    return;
  }
  if (sel?.source === 'tray' && (tapped === undefined || tapped === sel.color)) return setSel(null);
  if (tapped === undefined) return;
  view.flush();
  setSel(liftTray(s, slot));
}

function afterMove(solved: boolean) {
  updateButtons();
  persist(solved);
}

function updateButtons() {
  const done = !level || !state || isSolved(level.board, state);
  ($('#b-undo') as HTMLButtonElement).disabled = done || state!.history.length === 0;
  ($('#b-restart') as HTMLButtonElement).disabled = done || state!.moves === 0;
}

$('#b-undo').addEventListener('click', () => {
  if (!level || !state || isSolved(level.board, state)) return;
  sel = null;
  if (undo(state)) {
    view.snap();
    updateButtons();
    persist();
  } else view.snap();
});

$('#b-restart').addEventListener('click', () => {
  if (!level || !state || state.moves === 0) return;
  showDialog('Start over?', 'Every gem goes back to where it started.', 'Restart', 'Keep going', () => {
    if (!level) return;
    state = newPuzzle(level.board, level.start);
    sel = null;
    view.setLevel(level.board, state);
    updateButtons();
    persist(true);
  });
});

$('#b-back').addEventListener('click', () => {
  persist(true);
  showGallery();
});

fitBtn.addEventListener('click', () => view.resetZoom());

// ---- dialogs -------------------------------------------------------------------

let onPrimary: (() => void) | null = null;
let onSecondary: (() => void) | null = null;

function showDialog(title: string, text: string, primary: string, secondary: string | null, yes: () => void, no?: () => void) {
  $('#o-title').textContent = title;
  $('#o-text').textContent = text;
  $('#o-primary').textContent = primary;
  const sec = $('#o-secondary');
  sec.hidden = !secondary;
  sec.textContent = secondary ?? '';
  onPrimary = yes;
  onSecondary = no ?? null;
  overlay.hidden = false;
}

function hideOverlay() {
  overlay.hidden = true;
  onPrimary = onSecondary = null;
}

$('#o-primary').addEventListener('click', () => {
  const f = onPrimary;
  hideOverlay();
  f?.();
});
$('#o-secondary').addEventListener('click', () => {
  const f = onSecondary;
  hideOverlay();
  f?.();
});

function showComplete() {
  if (!level || !state) return;
  completeChime();
  const hasNext = levelIndex + 1 < LEVELS.length;
  showDialog(
    `${level.picture.name} is done!`,
    `All ${level.board.size} gems are in place, in ${state.moves} moves.`,
    hasNext ? 'Next picture' : 'Gallery',
    hasNext ? 'Gallery' : null,
    () => (hasNext ? openLevel(levelIndex + 1) : showGallery()),
    () => showGallery(),
  );
}

// ---- gallery ---------------------------------------------------------------------

function statusOf(i: number): CardStatus {
  const id = LEVELS[i].picture.id;
  if (save.completed.includes(id)) return 'done';
  if (save.progress[id]) return 'progress';
  const unlocked = i === 0 || !!save.unlockAll || save.completed.includes(LEVELS[i - 1].picture.id);
  return unlocked ? 'open' : 'locked';
}

/** Which cells hold their right gem in a saved game. */
function placedCells(i: number): boolean[] | undefined {
  const saved = save.progress[LEVELS[i].picture.id];
  if (!saved) return undefined;
  const { board } = getLevel(i);
  return saved.gems.map((g, c) => g >= 0 && g === board.target[c]);
}

function renderGallery() {
  ($('#unlock-note') as HTMLElement).hidden = !save.unlockAll;
  cards.textContent = '';
  const px = Math.round(170 * scale * Math.min(3, window.devicePixelRatio || 1));
  LEVELS.forEach((lvl, i) => {
    const status = statusOf(i);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `level-card ${status}`;
    const c = document.createElement('canvas');
    const placed = status === 'progress' ? placedCells(i) : undefined;
    drawThumb(c, { index: i, picture: lvl.picture, status, filled: placed }, px);
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = status === 'locked' ? `Picture ${i + 1}` : lvl.picture.name;
    const meta = document.createElement('div');
    meta.className = 'meta';
    const size = `${lvl.picture.grid[0].length}×${lvl.picture.grid.length}`;
    let pct = 0;
    if (placed) pct = Math.floor((100 * placed.filter(Boolean).length) / getLevel(i).board.size);
    meta.textContent =
      status === 'done' ? `Finished · ${size}` : status === 'progress' ? `${pct}% placed · ${size}` : status === 'open' ? `Ready · ${size}` : 'Locked';
    btn.append(c, name, meta);
    if (status === 'locked') btn.setAttribute('aria-disabled', 'true');
    btn.setAttribute('aria-label', `${name.textContent}, ${meta.textContent}`);
    btn.addEventListener('click', () => {
      unlockAudio();
      if (status === 'locked') {
        // Say why instead of silently ignoring the click.
        meta.textContent = `Finish ${LEVELS[i - 1].picture.name} first`;
        btn.classList.remove('nope');
        void btn.offsetWidth;
        btn.classList.add('nope');
        return;
      }
      openLevel(i);
    });
    cards.append(btn);
  });
}

// ---- testing: open every level ------------------------------------------------------
// Tap the gallery title 5 times quickly to turn it on or off. Saved on this
// device only.

function setUnlockAll(on: boolean) {
  save.unlockAll = on || undefined;
  persist(true);
  if (!gallery.hidden) renderGallery();
}

let titleTaps: number[] = [];
$('.gal-head h1').addEventListener('click', () => {
  const now = performance.now();
  titleTaps = [...titleTaps.filter((t) => now - t < 2500), now];
  if (titleTaps.length >= 5) {
    titleTaps = [];
    setUnlockAll(!save.unlockAll);
  }
});
$('#unlock-off').addEventListener('click', () => setUnlockAll(false));

function showGallery() {
  levelIndex = -1;
  level = null;
  state = null;
  sel = null;
  hideOverlay();
  game.hidden = true;
  gallery.hidden = false;
  view.setPaused(true);
  renderGallery();
  persist(true);
}

// ---- sound ---------------------------------------------------------------------------

const SPEAKER = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SPEAKER_OFF = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9 5 6M22 9l-5 6"/></svg>';

function renderMute() {
  document.querySelectorAll<HTMLButtonElement>('.mute-btn').forEach((b) => {
    b.innerHTML = isMuted() ? SPEAKER_OFF : SPEAKER;
    b.setAttribute('aria-label', isMuted() ? 'Sound off' : 'Sound on');
    b.setAttribute('aria-pressed', String(!isMuted()));
  });
}

document.querySelectorAll('.mute-btn').forEach((b) =>
  b.addEventListener('click', () => {
    unlockAudio();
    setMuted(!isMuted());
    renderMute();
    persist();
  }),
);

// ---- day / night ----------------------------------------------------------------------

const MOON = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const SUN =
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
const systemDark = matchMedia('(prefers-color-scheme: dark)');

function applyTheme(name: ThemeName) {
  setTheme(name);
  setQuiet(name === 'night');
  document.documentElement.dataset.theme = name;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', name === 'night' ? '#15111f' : '#ece5f3');
  document.querySelectorAll<HTMLButtonElement>('.night-btn').forEach((b) => {
    const night = name === 'night';
    b.innerHTML = night ? SUN : MOON;
    b.setAttribute('aria-label', night ? 'Switch to day mode' : 'Switch to night mode');
    b.setAttribute('aria-pressed', String(night));
  });
  if (!gallery.hidden) renderGallery();
}

document.querySelectorAll('.night-btn').forEach((b) =>
  b.addEventListener('click', () => {
    save.theme = theme().name === 'night' ? 'day' : 'night';
    applyTheme(save.theme);
    persist();
  }),
);
// Until the player picks, follow the phone's own dark mode.
systemDark.addEventListener?.('change', () => {
  if (!save.theme) applyTheme(systemDark.matches ? 'night' : 'day');
});

// ---- browser behaviour -------------------------------------------------------------

// Audio may only start after a user gesture (iOS Safari, Android Chrome).
document.addEventListener('pointerdown', unlockAudio, { passive: true });
// iOS Safari: block page pinch-zoom and double-tap zoom (the picture has its own zoom).
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
// No rubber-banding or pull-to-refresh, except inside the gallery's own scroller.
document.addEventListener(
  'touchmove',
  (e) => {
    if (!(e.target as Element).closest?.('.scroll')) e.preventDefault();
  },
  { passive: false },
);

// ---- start -----------------------------------------------------------------------

renderMute();
applyTheme(save.theme ?? (systemDark.matches ? 'night' : 'day'));
layoutStage();
if (save.current >= 0 && save.current < LEVELS.length && statusOf(save.current) !== 'locked') openLevel(save.current);
else showGallery();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is optional */
    });
  });
}
