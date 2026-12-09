// The game rules. "Connected" means touching in any of the eight directions,
// diagonals included. Mutates the state it is given; returns events for the view.
//
// Every cell needs one color (its background) and holds one gem. Tap a
// misplaced gem: it and every connected misplaced gem of the same color lift.
// Tap an empty cell that needs that color: the lifted gems fill it and the
// connected empty cells of that color, nearest the tap first; gems that do not
// fit stay lifted, ready for another spot. Or tap the tray to park them. Gems in their right cell lock.

import { TRAY_SIZE } from './constants.ts';
import { spread } from './board.ts';
import { EMPTY, type Board, type Move, type Origin, type PuzzleEvent, type PuzzleState, type Selection } from './types.ts';

export function newPuzzle(board: Board, start: Int16Array): PuzzleState {
  if (start.length !== board.w * board.h) throw new Error('Start layout does not match the board');
  return { gems: Int16Array.from(start), tray: [], history: [], moves: 0 };
}

export function isLocked(board: Board, state: PuzzleState, cell: number): boolean {
  return board.target[cell] >= 0 && state.gems[cell] === board.target[cell];
}

export function isMisplaced(board: Board, state: PuzzleState, cell: number): boolean {
  return board.target[cell] >= 0 && state.gems[cell] >= 0 && state.gems[cell] !== board.target[cell];
}

export function isSolved(board: Board, state: PuzzleState): boolean {
  for (let c = 0; c < board.target.length; c++) if (board.target[c] >= 0 && state.gems[c] !== board.target[c]) return false;
  return true;
}

/** True when every cell that needs `color` holds its gem. */
export function isColorDone(board: Board, state: PuzzleState, color: number): boolean {
  for (let c = 0; c < board.target.length; c++) if (board.target[c] === color && state.gems[c] !== color) return false;
  return true;
}

export function solvedCount(board: Board, state: PuzzleState): number {
  let n = 0;
  for (let c = 0; c < board.target.length; c++) if (isLocked(board, state, c)) n++;
  return n;
}

// ---- lifting ---------------------------------------------------------------

/** Lift the misplaced gem at `cell` and every connected misplaced gem of its color. */
export function lift(board: Board, state: PuzzleState, cell: number): Selection | null {
  if (!isMisplaced(board, state, cell)) return null;
  const color = state.gems[cell];
  const cells = spread(board, cell, (c) => state.gems[c] === color && isMisplaced(board, state, c));
  return { source: 'board', color, cells };
}

/** Lift every tray gem of the tapped gem's color, the tapped one first, then its nearest. */
export function liftTray(state: PuzzleState, slot: number): Selection | null {
  const color = state.tray[slot];
  if (color === undefined) return null;
  const slots = state.tray
    .map((c, i) => (c === color ? i : -1))
    .filter((i) => i >= 0)
    .sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot) || a - b);
  return { source: 'tray', color, slots };
}

export function selectionSize(sel: Selection): number {
  return sel.source === 'board' ? sel.cells.length : sel.slots.length;
}

function origins(sel: Selection): Origin[] {
  return sel.source === 'board'
    ? sel.cells.map((cell) => ({ kind: 'cell' as const, cell }))
    : sel.slots.map((slot) => ({ kind: 'tray' as const, slot }));
}

// ---- moving ------------------------------------------------------------------

function record(state: PuzzleState): Move {
  return { cells: [], trayBefore: state.tray.slice() };
}

function setCell(state: PuzzleState, move: Move, cell: number, gem: number) {
  if (!move.cells.some(([c]) => c === cell)) move.cells.push([cell, state.gems[cell]]);
  state.gems[cell] = gem;
}

/** The empty cells a drop at `cell` would fill, nearest the tap first. */
export function dropRegion(board: Board, state: PuzzleState, color: number, cell: number): number[] {
  if (state.gems[cell] !== EMPTY || board.target[cell] !== color) return [];
  return spread(board, cell, (c) => state.gems[c] === EMPTY && board.target[c] === color);
}

export function canDrop(board: Board, state: PuzzleState, sel: Selection, cell: number): boolean {
  return state.gems[cell] === EMPTY && board.target[cell] === sel.color;
}

/** Put the lifted gems into the empty cells at `cell`. Returns null if that cell can't take them. */
export function drop(board: Board, state: PuzzleState, sel: Selection, cell: number): PuzzleEvent | null {
  const region = dropRegion(board, state, sel.color, cell);
  if (region.length === 0) return null;
  const from = origins(sel);
  const k = Math.min(from.length, region.length);
  const move = record(state);
  const movers = from.slice(0, k);
  for (let i = 0; i < k; i++) {
    const o = movers[i];
    if (o.kind === 'cell') setCell(state, move, o.cell, EMPTY);
    setCell(state, move, region[i], sel.color);
  }
  if (sel.source === 'tray') {
    const gone = movers.map((o) => (o as { slot: number }).slot).sort((a, b) => b - a);
    for (const s of gone) state.tray.splice(s, 1);
  }
  state.history.push(move);
  state.moves++;
  return { type: 'drop', color: sel.color, from: movers, to: region.slice(0, k), left: from.slice(k), colorDone: isColorDone(board, state, sel.color), solved: isSolved(board, state) };
}

/** Park lifted board gems in the tray, as many as fit. Returns null if none fit. */
/**
 * What stays lifted after a move: the gems that did not fit, or null when all
 * of them were placed. Tray slots are renumbered, since the tray closed up.
 */
export function leftover(e: PuzzleEvent): Selection | null {
  if (e.left.length === 0) return null;
  if (e.left[0].kind === 'cell') return { source: 'board', color: e.color, cells: e.left.map((o) => (o as { cell: number }).cell) };
  const gone = e.type === 'drop' ? e.from.map((o) => (o as { slot: number }).slot) : [];
  const slots = e.left.map((o) => {
    const s = (o as { slot: number }).slot;
    return s - gone.filter((g) => g < s).length;
  });
  return { source: 'tray', color: e.color, slots };
}

export function park(state: PuzzleState, sel: Selection): PuzzleEvent | null {
  if (sel.source !== 'board') return null;
  const k = Math.min(sel.cells.length, TRAY_SIZE - state.tray.length);
  if (k <= 0) return null;
  const move = record(state);
  const from = sel.cells.slice(0, k);
  const slots: number[] = [];
  for (const c of from) {
    setCell(state, move, c, EMPTY);
    slots.push(state.tray.length);
    state.tray.push(sel.color);
  }
  state.history.push(move);
  state.moves++;
  return { type: 'park', color: sel.color, from, slots, left: origins(sel).slice(k) };
}

export function undo(state: PuzzleState): boolean {
  const move = state.history.pop();
  if (!move) return false;
  for (let i = move.cells.length - 1; i >= 0; i--) {
    const [cell, before] = move.cells[i];
    state.gems[cell] = before;
  }
  state.tray = move.trayBefore.slice();
  state.moves--;
  return true;
}

/**
 * True if the player has a move that locks at least one gem. With the tray
 * holding k gems there are exactly k empty cells, and the right gem for any
 * empty cell is either misplaced or in the tray, so this only fails when the
 * board is full (then parking opens it) or the picture is done.
 */
export function hasProgressMove(board: Board, state: PuzzleState): boolean {
  for (let c = 0; c < board.target.length; c++) {
    if (state.gems[c] !== EMPTY || board.target[c] < 0) continue;
    const want = board.target[c];
    if (state.tray.includes(want)) return true;
    for (let d = 0; d < board.target.length; d++) if (state.gems[d] === want && isMisplaced(board, state, d)) return true;
  }
  return false;
}

// ---- persistence -------------------------------------------------------------

export interface SerializedPuzzle {
  gems: number[];
  tray: number[];
  history: Move[];
  moves: number;
}

export function serialize(state: PuzzleState): SerializedPuzzle {
  return { gems: Array.from(state.gems), tray: state.tray.slice(), history: state.history, moves: state.moves };
}

export function deserialize(data: SerializedPuzzle): PuzzleState {
  return { gems: Int16Array.from(data.gems), tray: data.tray.slice(), history: data.history ?? [], moves: data.moves ?? 0 };
}
