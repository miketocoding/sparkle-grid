// Pure data types for the game rules. No DOM in src/core.

/** A picture as stored in level JSON. */
export interface LevelPicture {
  id: string;
  name: string;
  /** Hex colors. */
  palette: string[];
  /** [row][col] palette index, null = not part of the picture. */
  grid: (number | null)[][];
}

/** Static data about a level's picture. Never changes during play. */
export interface Board {
  w: number;
  h: number;
  palette: string[];
  /** Per cell: the color it needs (palette index), -1 = not part of the picture. Index = y * w + x. */
  target: Int16Array;
  /** Number of cells that are part of the picture. */
  size: number;
}

/** Empty cell marker in PuzzleState.gems. */
export const EMPTY = -1;

export interface PuzzleState {
  /** Per cell: color of the gem sitting there, EMPTY, or -1 for non-picture cells. */
  gems: Int16Array;
  /** Gem colors parked in the tray, in slot order. */
  tray: number[];
  history: Move[];
  moves: number;
}

/**
 * Gems lifted and hovering, waiting for the player to choose where they go.
 * Ordered from the gem the player tapped outward: if not all of them fit,
 * the ones at the end stay lifted.
 */
export type Selection =
  | { source: 'board'; color: number; cells: number[] }
  | { source: 'tray'; color: number; slots: number[] };

/** Everything needed to undo one move. */
export interface Move {
  /** [cell, gem before the move] for every cell that changed. */
  cells: [number, number][];
  trayBefore: number[];
}

export type Origin = { kind: 'cell'; cell: number } | { kind: 'tray'; slot: number };

export type PuzzleEvent =
  | {
      type: 'drop';
      color: number;
      /** Where each moving gem came from, in the same order as `to`. */
      from: Origin[];
      /** The cells they land in, nearest the tapped cell first. */
      to: number[];
      /** Lifted gems that did not fit. They stay lifted (see `leftover`). */
      left: Origin[];
      /** True when this move put the last gem of its color in place. */
      colorDone: boolean;
      /** True when this move finished the picture. */
      solved: boolean;
    }
  | {
      type: 'park';
      color: number;
      from: number[];
      /** Tray slots they land in. */
      slots: number[];
      /** Lifted gems that did not fit in the tray. They stay lifted. */
      left: Origin[];
    };
