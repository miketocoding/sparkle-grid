import type { LevelPicture } from '../core/types.ts';
import { buildBoard } from '../core/board.ts';
import { scramble } from '../core/scramble.ts';
import type { Board } from '../core/types.ts';
import heart from './pictures/heart.json';
import sun from './pictures/sun.json';
import mushroom from './pictures/mushroom.json';
import flower from './pictures/flower.json';
import cactus from './pictures/cactus.json';
import fish from './pictures/fish.json';
import house from './pictures/house.json';
import cat from './pictures/cat.json';
import tree from './pictures/tree.json';
import dog from './pictures/dog.json';

export interface LevelEntry {
  picture: LevelPicture;
  /** Seed for the starting scramble; a level always starts the same way. */
  seed: number;
}

export interface Level {
  index: number;
  picture: LevelPicture;
  board: Board;
  /** Starting gem layout (see core/scramble.ts). */
  start: Int16Array;
}

/** Level order. Difficulty tuning (more colors, smaller patches) comes later. */
export const LEVELS: LevelEntry[] = [
  { picture: heart as LevelPicture, seed: 1039 },
  { picture: sun as LevelPicture, seed: 2004 },
  { picture: mushroom as LevelPicture, seed: 3046 },
  { picture: flower as LevelPicture, seed: 4020 },
  { picture: cactus as LevelPicture, seed: 5126 },
  { picture: fish as LevelPicture, seed: 6074 },
  { picture: house as LevelPicture, seed: 7097 },
  { picture: cat as LevelPicture, seed: 9854 },
  { picture: tree as LevelPicture, seed: 9114 },
  { picture: dog as LevelPicture, seed: 11519 },
];

const cache = new Map<number, Level>();

export function getLevel(index: number): Level {
  let level = cache.get(index);
  if (!level) {
    const { picture, seed } = LEVELS[index];
    const board = buildBoard(picture);
    level = { index, picture, board, start: scramble(board, seed) };
    cache.set(index, level);
  }
  return level;
}
