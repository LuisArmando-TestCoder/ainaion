/** @central Dice that always fall the same way: a seed and a salt give one row of numbers from zero to below one, so whatever is strewn with them grows the same every time. */
import { hash3 } from './noise.ts';

export type Dice = () => number;

export function diceOf(seed: number, salt: number): Dice {
  let rolled = 0;
  return () => (hash3(rolled++, salt, 0, seed) >>> 8) / 0x1000000;
}
