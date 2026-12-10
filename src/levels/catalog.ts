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
import watermelon from './pictures/watermelon.json';
import icecream from './pictures/icecream.json';
import donut from './pictures/donut.json';
import frog from './pictures/frog.json';
import duck from './pictures/duck.json';
import bee from './pictures/bee.json';
import butterfly from './pictures/butterfly.json';
import octopus from './pictures/octopus.json';
import panda from './pictures/panda.json';
import hedgehog from './pictures/hedgehog.json';
import pineapple from './pictures/pineapple.json';
import rocket from './pictures/rocket.json';
import snowman from './pictures/snowman.json';
import kite from './pictures/kite.json';
import jellyfish from './pictures/jellyfish.json';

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
 * Level order, ranked by the moves a good player needs plus the number of
 * gems (time to play). The first 12 ramp up gently; after that easier and
 * harder levels alternate, so each long level is followed by a breather.
 * Pictures stay at about 450 gems or fewer so no level drags.
 */
export const LEVELS: LevelEntry[] = [
  { picture: heart as LevelPicture, seed: 1857 },
  { picture: cactus as LevelPicture, seed: 5272 },
  { picture: sun as LevelPicture, seed: 3009 },
  { picture: flower as LevelPicture, seed: 5130 },
  { picture: mushroom as LevelPicture, seed: 3433 },
  { picture: fish as LevelPicture, seed: 6652 },
  { picture: icecream as LevelPicture, seed: 100446 },
  { picture: strawberry as LevelPicture, seed: 11859 },
  { picture: rainbow as LevelPicture, seed: 16250 },
  { picture: bee as LevelPicture, seed: 31950 },
  { picture: duck as LevelPicture, seed: 200525 },
  { picture: house as LevelPicture, seed: 7698 },
  { picture: sailboat as LevelPicture, seed: 13886 },
  { picture: frog as LevelPicture, seed: 29507 },
  { picture: kite as LevelPicture, seed: 39193 },
  { picture: tree as LevelPicture, seed: 300331 },
  { picture: watermelon as LevelPicture, seed: 27228 },
  { picture: lighthouse as LevelPicture, seed: 100132 },
  { picture: turtle as LevelPicture, seed: 19005 },
  { picture: snowman as LevelPicture, seed: 38979 },
  { picture: ladybug as LevelPicture, seed: 12533 },
  { picture: moon as LevelPicture, seed: 20605 },
  { picture: rocket as LevelPicture, seed: 37721 },
  { picture: pineapple as LevelPicture, seed: 36566 },
  { picture: snail as LevelPicture, seed: 60431 },
  { picture: donut as LevelPicture, seed: 200242 },
  { picture: balloon as LevelPicture, seed: 200058 },
  { picture: hedgehog as LevelPicture, seed: 200486 },
  { picture: butterfly as LevelPicture, seed: 33395 },
  { picture: panda as LevelPicture, seed: 100633 },
  { picture: teacup as LevelPicture, seed: 24380 },
  { picture: bunny as LevelPicture, seed: 200082 },
  { picture: cupcake as LevelPicture, seed: 200341 },
  { picture: octopus as LevelPicture, seed: 33316 },
  { picture: whale as LevelPicture, seed: 22511 },
  { picture: dog as LevelPicture, seed: 300553 },
  { picture: penguin as LevelPicture, seed: 400723 },
  { picture: owl as LevelPicture, seed: 100365 },
  { picture: jellyfish as LevelPicture, seed: 100023 },
  { picture: cat as LevelPicture, seed: 9482 },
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
