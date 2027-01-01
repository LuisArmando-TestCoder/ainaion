/** @central When a motion is worth working out. A shape goes when it is too low for a pixel, and a motion goes when it carries the body less than one: nobody can tell a joint that sways by half a pixel from one that holds still. Every motion of every body says how many metres it moves at most and asks here, so nobody ever types a distance for one. `settles` is between how many pixels a motion dies down. What is found by halving, as how far a leg folds, is halved only until the rest is a small `share` of a pixel, which `halvingsFor` counts. */
import { smoothstep } from '../../math/smoothstep.ts';
import { pixelFrom } from '../geometry/stands-out.ts';

export const STILL_MOVES = { settles: [0.75, 2], share: 0.2, mostHalvings: 34 } as const;

const [GONE, WHOLE] = STILL_MOVES.settles;

export const stillMoves = (metres: number, metresAway: number): number => (metresAway <= 0 ? 1 : smoothstep(GONE, WHOLE, metres / pixelFrom(metresAway)));

export function halvingsFor(metres: number, metresAway: number): number {
  const { share, mostHalvings } = STILL_MOVES;
  const fine = pixelFrom(metresAway) * share;
  return fine <= 0 ? mostHalvings : Math.max(1, Math.min(mostHalvings, Math.ceil(Math.log2(metres / fine))));
}
