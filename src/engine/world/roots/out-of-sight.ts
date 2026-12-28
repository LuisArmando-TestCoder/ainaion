/** @central What solid ground hides of the rift from an eye that stands on the plain beside it. Past `wide` metres from the middle, everything under `solidUnder` is stone from end to end, so a sight that has sunk that low before it reaches the rift ends in the ground. The planetoid is round, so a true sight runs lower still than the level one reckoned here. The doline of the far caves is a hole in that solid ground, so nothing in it is ever left out. An eye under a film sees only what stands above it. */
import { plainAt } from './gorge.ts';
import { DOLINE } from './far-cave.ts';
import type { Spot } from './root-plan.ts';

export const RIFT_GROUND = { wide: 300, solidUnder: 158, overFilm: 0.5 } as const;

export const isInDoline = ([x, , z]: Spot, radius: number): boolean => Math.hypot(x - DOLINE.at[0], z - DOLINE.at[1]) < DOLINE.radius * 1.42 + radius;

export type HidesBall = (centre: Spot, radius: number) => boolean;

const HIDES_NOTHING: HidesBall = () => false;

export function groundHidesFrom([x, y, z]: Spot, film?: number): HidesBall {
  if (film !== undefined) return ([, middle], radius) => middle + radius < film - RIFT_GROUND.overFilm;
  const [side, away] = [Math.sign(x), Math.abs(x)];
  if (away <= RIFT_GROUND.wide || y <= plainAt(x, z)) return HIDES_NOTHING;
  return (centre, radius) => {
    if (isInDoline(centre, radius)) return false;
    const [across, middle] = centre;
    const farthest = away - (side * across - radius);
    const share = farthest <= away - RIFT_GROUND.wide ? 1 : (away - RIFT_GROUND.wide) / farthest;
    return middle + radius < y && y + (middle + radius - y) * share < RIFT_GROUND.solidUnder;
  };
}
