import { describe, expect, it } from 'vitest';
import { TRAY_SIZE } from '../src/core/constants.ts';
import {
  canDrop,
  deserialize,
  drop,
  hasProgressMove,
  isSolved,
  leftover,
  lift,
  liftTray,
  newPuzzle,
  park,
  serialize,
  solvedCount,
  undo,
} from '../src/core/puzzle.ts';
import { makeRng } from '../src/core/rng.ts';
import { getLevel, LEVELS } from '../src/levels/catalog.ts';
import type { Selection } from '../src/core/types.ts';
import { rows, setup } from './helpers.ts';

describe('lifting', () => {
  it('lifts connected misplaced gems of the tapped color, nearest first', () => {
    const { board, gems } = setup(['0000', '1111'], ['1101', '0010']);
    const s = newPuzzle(board, gems);
    expect(lift(board, s, 0)).toEqual({ source: 'board', color: 1, cells: [0, 1] });
  });

  it('connects diagonally too', () => {
    // The 1s touch only at corners; all three lift together.
    const { board, gems } = setup(['000', '000', '000'], ['1__', '_1_', '__1']);
    const s = newPuzzle(board, gems);
    expect(lift(board, s, 4)).toEqual({ source: 'board', color: 1, cells: [4, 0, 8] });
  });

  it('does not include correctly placed gems, and cannot lift them', () => {
    // Bottom-left gem is a 1 on a 1 cell: locked.
    const { board, gems } = setup(['00', '11'], ['11', '10']);
    const s = newPuzzle(board, gems);
    expect(lift(board, s, 2)).toBeNull();
    expect(lift(board, s, 0)).toEqual({ source: 'board', color: 1, cells: [0, 1] });
  });

  it('does nothing on empty cells', () => {
    const { board, gems } = setup(['01'], ['_0']);
    expect(lift(board, newPuzzle(board, gems), 0)).toBeNull();
  });

  it('lifts every tray gem of the tapped color, tapped slot first', () => {
    const { board, gems } = setup(['0'], ['_']);
    const s = newPuzzle(board, gems);
    s.tray = [1, 0, 1, 1, 2];
    expect(liftTray(s, 2)).toEqual({ source: 'tray', color: 1, slots: [2, 3, 0] });
    expect(liftTray(s, 9)).toBeNull();
  });
});

describe('dropping', () => {
  it('fills the tapped empty cell and connected empty cells of that color, nearest the tap first', () => {
    const { board, gems } = setup(['0000', '1111'], ['____', '0000']);
    const s = newPuzzle(board, gems);
    const sel = lift(board, s, 4)!; // the four 0s on the 1 row
    const e = drop(board, s, sel, 2)!;
    expect(e.type).toBe('drop');
    expect(e.type === 'drop' && e.to).toEqual([2, 1, 3, 0]);
    expect(rows(board, s.gems)).toEqual(['0000', '____']);
    expect(e.type === 'drop' && e.solved).toBe(false);
    expect(e.type === 'drop' && e.colorDone).toBe(true); // every 0 cell is filled
  });

  it('fills empty cells that touch only diagonally', () => {
    const { board, gems } = setup(['011', '101', '110'], ['_00', '0_0', '00_']);
    const s = newPuzzle(board, gems);
    s.tray = [0, 0, 0];
    const e = drop(board, s, liftTray(s, 0)!, 0)!;
    expect(e.type === 'drop' && e.to).toEqual([0, 4, 8]);
  });

  it('when the region is big enough, nothing stays lifted', () => {
    const { board, gems } = setup(['0011', '1100'], ['__00', '1111']);
    const s = newPuzzle(board, gems);
    const sel = lift(board, s, 2)!; // the two 0s on 1 cells
    expect(sel.source === 'board' && sel.cells).toEqual([2, 3]);
    const e = drop(board, s, sel, 0)!;
    expect(e.left).toEqual([]);
    expect(leftover(e)).toBeNull();
    expect(e.type === 'drop' && e.colorDone).toBe(false); // the bottom-right 0 cells are still empty
    expect(rows(board, s.gems)).toEqual(['00__', '1111']);
  });

  it('keeps the gems farthest from the tap lifted when the region is too small', () => {
    const { board, gems } = setup(['0111', '1111'], ['_000', '1111']);
    const s = newPuzzle(board, gems);
    const sel = lift(board, s, 1)!; // three 0s on 1 cells: 1,2,3
    const e = drop(board, s, sel, 0)!;
    expect(e.type === 'drop' && e.from).toEqual([{ kind: 'cell', cell: 1 }]);
    expect(e.type === 'drop' && e.colorDone).toBe(true); // the only 0 cell
    expect(e.left).toEqual([
      { kind: 'cell', cell: 2 },
      { kind: 'cell', cell: 3 },
    ]);
    expect(rows(board, s.gems)).toEqual(['0_00', '1111']);
    // They are still lifted, ready to drop somewhere else.
    expect(leftover(e)).toEqual({ source: 'board', color: 0, cells: [2, 3] });
  });

  it('only accepts an empty cell that needs the lifted color', () => {
    const { board, gems } = setup(['01', '11'], ['_1', '0_']);
    const s = newPuzzle(board, gems);
    const sel = lift(board, s, 2)!; // a 0 sitting on a 1 cell
    expect(canDrop(board, s, sel, 3)).toBe(false); // empty, but needs a 1
    expect(canDrop(board, s, sel, 0)).toBe(true); // empty and needs a 0
    expect(drop(board, s, sel, 3)).toBeNull();
    expect(drop(board, s, sel, 1)).toBeNull(); // occupied
  });

  it('tray gems that do not fit stay lifted, renumbered as the tray closes up', () => {
    const { board, gems } = setup(['00', '11'], ['_1', '11']);
    const s = newPuzzle(board, gems);
    s.tray = [0, 2, 0, 0];
    const e = drop(board, s, liftTray(s, 2)!, 0)!; // lifts slots 2, 3, 0; one fits
    expect(s.tray).toEqual([0, 2, 0]);
    expect(leftover(e)).toEqual({ source: 'tray', color: 0, slots: [2, 0] });
  });

  it('drops tray gems and removes them from the tray', () => {
    const { board, gems } = setup(['00', '11'], ['__', '11']);
    const s = newPuzzle(board, gems);
    s.tray = [0, 2, 0];
    const e = drop(board, s, liftTray(s, 0)!, 0)!;
    expect(e.type === 'drop' && e.to).toEqual([0, 1]);
    expect(s.tray).toEqual([2]);
    expect(isSolved(board, s)).toBe(true);
  });
});

describe('tray', () => {
  it('parks lifted gems, emptying their cells', () => {
    // The two 1s touch at a corner, so both lift and park.
    const { board, gems } = setup(['01', '10'], ['10', '01']);
    const s = newPuzzle(board, gems);
    const e = park(s, lift(board, s, 0)!)!;
    expect(e.type).toBe('park');
    expect(s.tray).toEqual([1, 1]);
    expect(rows(board, s.gems)).toEqual(['_0', '0_']);
  });

  it(`holds ${TRAY_SIZE} gems; extra gems stay lifted`, () => {
    const n = TRAY_SIZE + 3;
    const { board, gems } = setup(['0'.repeat(n), '1'.repeat(n)], ['1'.repeat(n), '0'.repeat(n)]);
    const s = newPuzzle(board, gems);
    const e = park(s, lift(board, s, 0)!)!;
    expect(s.tray).toHaveLength(TRAY_SIZE);
    expect(e.left).toHaveLength(3);
    expect(leftover(e)).toEqual({ source: 'board', color: 1, cells: [20, 21, 22] });
    expect(park(s, lift(board, s, n)!)).toBeNull(); // full
  });

  it('tray gems cannot be parked again', () => {
    const { board, gems } = setup(['0'], ['_']);
    const s = newPuzzle(board, gems);
    s.tray = [0];
    expect(park(s, liftTray(s, 0)!)).toBeNull();
  });
});

describe('undo', () => {
  it('reverses moves exactly, back to the start', () => {
    const level = getLevel(0);
    const s = newPuzzle(level.board, level.start);
    const snaps = [JSON.stringify(serialize({ ...s, history: [] }))];
    const rng = makeRng(7);
    for (let i = 0; i < 25; i++) {
      if (!randomMove(level.board, s, rng)) break;
      snaps.push(JSON.stringify(serialize({ ...s, history: [] })));
    }
    while (undo(s)) {
      snaps.pop();
      expect(JSON.stringify(serialize({ ...s, history: [] }))).toBe(snaps.at(-1));
    }
    expect(snaps).toHaveLength(1);
  });

  it('survives a save and load', () => {
    const { board, gems } = setup(['01'], ['10']);
    const s = newPuzzle(board, gems);
    park(s, lift(board, s, 0)!);
    const loaded = deserialize(JSON.parse(JSON.stringify(serialize(s))));
    expect(undo(loaded)).toBe(true);
    expect(rows(board, loaded.gems)).toEqual(['10']);
    expect(loaded.tray).toEqual([]);
  });
});

/** One random legal move that changes the state. False if none was found. */
function randomMove(board: ReturnType<typeof getLevel>['board'], s: ReturnType<typeof newPuzzle>, rng: () => number): boolean {
  const cells = [...s.gems.keys()].filter((c) => board.target[c] >= 0);
  for (let tries = 0; tries < 200; tries++) {
    let sel: Selection | null;
    if (s.tray.length && rng() < 0.4) sel = liftTray(s, Math.floor(rng() * s.tray.length));
    else sel = lift(board, s, cells[Math.floor(rng() * cells.length)]);
    if (!sel) continue;
    const targets = cells.filter((c) => canDrop(board, s, sel!, c));
    if (targets.length && rng() < 0.8) {
      if (drop(board, s, sel, targets[Math.floor(rng() * targets.length)])) return true;
    } else if (park(s, sel)) return true;
  }
  return false;
}

describe('every level can be finished', () => {
  it.each(LEVELS.map((l, i) => [l.picture.id, i] as const))('%s: a player who keeps making useful moves always finishes', (_id, i) => {
    const { board, start } = getLevel(i);
    const s = newPuzzle(board, start);
    const rng = makeRng(i + 1);
    let guard = 0;
    while (!isSolved(board, s) && guard++ < board.size * 4) {
      expect(hasProgressMove(board, s) || s.tray.length === 0).toBe(true);
      const before = solvedCount(board, s);
      if (!greedyMove(board, s, rng)) break;
      expect(solvedCount(board, s)).toBeGreaterThanOrEqual(before);
    }
    expect(isSolved(board, s)).toBe(true);
  });
});

/**
 * A simple player: drop a tray color onto its empty cells if possible, else
 * move a misplaced group onto empty cells of its color, else park something.
 */
function greedyMove(board: ReturnType<typeof getLevel>['board'], s: ReturnType<typeof newPuzzle>, rng: () => number): boolean {
  const cells = [...s.gems.keys()].filter((c) => board.target[c] >= 0);
  const empty = cells.filter((c) => s.gems[c] === -1);
  for (let slot = 0; slot < s.tray.length; slot++) {
    const sel = liftTray(s, slot)!;
    const t = empty.find((c) => canDrop(board, s, sel, c));
    if (t !== undefined) return !!drop(board, s, sel, t);
  }
  for (const t of empty) {
    const from = cells.find((c) => s.gems[c] === board.target[t] && board.target[c] !== s.gems[c]);
    if (from !== undefined) return !!drop(board, s, lift(board, s, from)!, t);
  }
  const misplaced = cells.filter((c) => s.gems[c] >= 0 && s.gems[c] !== board.target[c]);
  if (!misplaced.length) return false;
  return !!park(s, lift(board, s, misplaced[Math.floor(rng() * misplaced.length)])!);
}
