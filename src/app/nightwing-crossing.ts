/** @central Finds where a flock's own way and a giant's own walk happen to cross. Neither is bent towards the other: the ways are fixed by the world, and only the moment is looked up, the way a whale before the sun is. */
import { dot, normalize, sub, type Vec3 } from '../engine/math/index.ts';
import { type Journey, NIGHTWING_JOURNEY } from '../engine/life/index.ts';
import { PLANET } from '../engine/world/index.ts';

export const NIGHTWING_CROSSING = { meetsAfter: 13, touches: 3, everyMetres: 3, squarest: 0.6, lookAside: 0.22 } as const;

export interface Track {
  readonly metres: number;
  readonly at: (travelled: number) => { readonly up: Vec3; readonly ahead: Vec3 };
}

export interface NightwingCrossing {
  readonly journey: number;
  readonly from: number;
  readonly track: number;
  readonly at: number;
}

const spotsAlong = (first: number, last: number): readonly number[] => Array.from({ length: Math.max(0, Math.floor((last - first) / NIGHTWING_CROSSING.everyMetres)) }, (_, index) => first + index * NIGHTWING_CROSSING.everyMetres);

export function nextCrossingOf(journeys: readonly Journey[], tracks: readonly Track[], travelled: number, isWanted: (up: Vec3) => boolean): NightwingCrossing | undefined {
  const closeEnough = Math.cos(NIGHTWING_CROSSING.touches / PLANET.radius);
  const runUp = NIGHTWING_CROSSING.meetsAfter * NIGHTWING_JOURNEY.pace;
  const passed = journeys.flatMap((journey, index) => spotsAlong(runUp, journey.metres - runUp).map((metres) => ({ index, metres, up: journey.at(metres) }))).filter(({ up }) => isWanted(up));
  for (const at of spotsAlong(travelled, travelled + tracks[0]!.metres)) {
    for (const [track, { at: placeAt }] of tracks.entries()) {
      const { up, ahead } = placeAt(at);
      const met = passed.find((spot) => dot(spot.up, up) > closeEnough && Math.abs(dot(ahead, normalize(sub(journeys[spot.index]!.at(spot.metres + 1), spot.up)))) < NIGHTWING_CROSSING.squarest);
      if (met) return { journey: met.index, from: met.metres - runUp, track, at };
    }
  }
  return undefined;
}
