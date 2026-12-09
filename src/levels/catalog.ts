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
import strawberry from './pictures/strawberry.json';
import ladybug from './pictures/ladybug.json';
import sailboat from './pictures/sailboat.json';
import cupcake from './pictures/cupcake.json';
import rainbow from './pictures/rainbow.json';
import balloon from './pictures/balloon.json';
import snail from './pictures/snail.json';
import owl from './pictures/owl.json';
import turtle from './pictures/turtle.json';
import moon from './pictures/moon.json';
import bunny from './pictures/bunny.json';
import whale from './pictures/whale.json';
import teacup from './pictures/teacup.json';
import penguin from './pictures/penguin.json';
import lighthouse from './pictures/lighthouse.json';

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

/**
 * Level order: each level a little harder than the last, ranked by the
 * moves a good player needs plus the number of gems (time to play).
 */
export const LEVELS: LevelEntry[] = [
  { picture: heart as LevelPicture, seed: 1857 },
  { picture: cactus as LevelPicture, seed: 5272 },
  { picture: sun as LevelPicture, seed: 3009 },
  { picture: flower as LevelPicture, seed: 5130 },
  { picture: mushroom as LevelPicture, seed: 3433 },
  { picture: fish as LevelPicture, seed: 6652 },
  { picture: strawberry as LevelPicture, seed: 11859 },
  { picture: rainbow as LevelPicture, seed: 16250 },
  { picture: house as LevelPicture, seed: 7698 },
  { picture: sailboat as LevelPicture, seed: 13886 },
  { picture: snail as LevelPicture, seed: 18481 },
  { picture: ladybug as LevelPicture, seed: 12533 },
  { picture: turtle as LevelPicture, seed: 19005 },
  { picture: teacup as LevelPicture, seed: 24380 },
  { picture: whale as LevelPicture, seed: 22511 },
  { picture: balloon as LevelPicture, seed: 17393 },
  { picture: moon as LevelPicture, seed: 20605 },
  { picture: lighthouse as LevelPicture, seed: 25953 },
  { picture: cupcake as LevelPicture, seed: 14285 },
  { picture: penguin as LevelPicture, seed: 24079 },
  { picture: bunny as LevelPicture, seed: 22173 },
  { picture: cat as LevelPicture, seed: 9482 },
  { picture: owl as LevelPicture, seed: 18128 },
  { picture: dog as LevelPicture, seed: 10269 },
  { picture: tree as LevelPicture, seed: 9689 },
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
