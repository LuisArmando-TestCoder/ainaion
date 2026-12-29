/** @central What the ears hear of the rivers: the water nearest to them, and the water a little up and a little down the stream from there. Three places are enough to stand inside the sound of a river, with one side of it coming and the other going. A place says how fast the water runs there, how white it is and how much of it there is; how loud that is belongs to the voice. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';
import { fallsIn, type RiverFalling, type RunningWater } from './falling.ts';
import type { RiverPoint } from './river-net.ts';

export const RIVER_EARS = { within: 70, besides: 11 } as const;

export interface RiverHeard {
  readonly at: Vec3;
  readonly speed: number;
  readonly white: number;
  readonly half: number;
}

type HeardLine = readonly RiverHeard[];

function heardAlong({ net, placeOf }: RunningWater): readonly HeardLine[] | undefined {
  const heard = (point: RiverPoint): RiverHeard => ({ at: placeOf(point), speed: point.speed, white: point.white, half: point.half });
  return net()?.lines.map((line) => line.map(heard));
}

export function fallsAmong(waters: readonly RunningWater[]): () => readonly RiverFalling[] {
  let [found, falls]: [number, readonly RiverFalling[]] = [0, []];
  return () => {
    const laid = waters.filter(({ net }) => net() !== undefined);
    if (laid.length !== found) [found, falls] = [laid.length, laid.flatMap(fallsIn)];
    return falls;
  };
}

export function listenToRivers(waters: readonly RunningWater[]): (ears: Vec3) => readonly RiverHeard[] {
  const known = new Map<RunningWater, readonly HeardLine[]>();
  const linesOf = (water: RunningWater): readonly HeardLine[] => {
    const lines = known.get(water) ?? heardAlong(water);
    if (lines) known.set(water, lines);
    return lines ?? [];
  };
  return (ears) => {
    const lines = waters.flatMap(linesOf);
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
