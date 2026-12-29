/** @central Every hole in the roof of the deep caves that lets the day in, told in one list: where it lies, how wide it is, where it opens into the cave (`foot`) and where it meets the open air (`top`). A hole that only pierces the roof of the great cave has no shaft, so there both are the same. One light reads the list, shaders/skylight.wgsl.ts, so a new hole needs a line here and no light of its own. */
import { CHIMNEY, farRoof } from './far-cave.ts';
import { GORGE } from './gorge.ts';
import { GREAT_CAVE } from './great-cave.ts';

export interface Skylight {
  readonly at: readonly [x: number, z: number];
  readonly radius: number;
  readonly spreads: number;
  readonly foot: number;
  readonly top: number;
}

const GREAT_LEVEL = -163;

export const GREAT_SKYLIGHTS: readonly Skylight[] = GREAT_CAVE.skylights.map(({ at, radius }) => ({ at, radius, spreads: radius, foot: GREAT_LEVEL, top: GREAT_LEVEL }));
export const CHIMNEY_SKYLIGHT: Skylight = { at: CHIMNEY.at, radius: CHIMNEY.radius, spreads: 28, foot: farRoof(...CHIMNEY.at) ?? CHIMNEY.foot, top: GORGE.rim };

export const SKYLIGHTS: readonly Skylight[] = [...GREAT_SKYLIGHTS, CHIMNEY_SKYLIGHT];
