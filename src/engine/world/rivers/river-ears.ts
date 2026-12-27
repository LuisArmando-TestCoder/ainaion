/** @central What the ears hear of the rivers: the water nearest to them, and the water a little up and a little down the stream from there. Three places are enough to stand inside the sound of a river, with one side of it coming and the other going. A place says how fast the water runs there, how white it is and how much of it there is; how loud that is belongs to the voice. */
import { distanceBetween, scale, type Vec3 } from '../../math/vec3.ts';
import { directionIn } from './country.ts';
import type { RiverLand } from './river-land.ts';
import type { RiverNet } from './river-net.ts';

export const RIVER_EARS = { within: 70, besides: 11 } as const;

export interface RiverHeard {
  readonly at: Vec3;
  readonly speed: number;
  readonly white: number;
  readonly half: number;
}

type Point = RiverNet['lines'][number][number];

export function listenToRivers({ country, netOf }: Pick<RiverLand, 'country' | 'netOf'>, seed: number): (ears: Vec3) => readonly RiverHeard[] {
  const heard = ({ at, level, speed, white, half }: Point): RiverHeard => ({ at: scale(directionIn(country, at), country.radius + level), speed, white, half });
  const lines = netOf(seed).lines.map((line) => line.map(heard));
  return (ears) => {
    const nearest = lines.reduce<{ readonly line: readonly RiverHeard[]; readonly index: number; readonly metres: number } | undefined>((best, line) => line.reduce((sofar, { at }, index) => {
      const metres = distanceBetween(at, ears);
      return metres < (sofar?.metres ?? RIVER_EARS.within) ? { line, index, metres } : sofar;
    }, best), undefined);
    if (!nearest) return [];
    const { line, index } = nearest;
    const farOff = (step: -1 | 1): RiverHeard => {
      let place = index;
      while (line[place + step] && distanceBetween(line[place]!.at, line[index]!.at) < RIVER_EARS.besides) place += step;
      return line[place]!;
    };
    return [line[index]!, farOff(-1), farOff(1)];
  };
}
