/** @central Where the boats lie before anybody has touched them: beached, with the bow up on the shore and the stern by the water. `strandedOn` draws a berth on the lake up to its nearest shore. `riverBoats` lays one on the bank of every river of a country, on a calm and wide reach with no fall close below it, `lakeBoat` one on the shore of the lake round the tree of light, and `boatsByPlaces` one on the river beside every place of the caves that shall have a boat. The river of the caves is laid long after the page has begun, so those are asked again whenever land arrives. */
import { add, cross, distanceBetween, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Mooring } from './moorings.ts';
import { shoreSideOf } from './moorings.ts';
import { type Planet, seaRadiusOf } from './planet.ts';
import { waterDepthAt } from './places.ts';
import { directionIn } from './rivers/country.ts';
import type { RiverLand } from './rivers/river-land.ts';
import type { WaterCourse } from './rivers/water-course.ts';
import { isCalmAt } from './rivers/calm-reach.ts';
import { BOATS_BY, berthBy, type CaveBerth, lakeBerth } from './roots/cave-berths.ts';
import { CAVE_RIVER } from './roots/cave-rivers.ts';
import { farFloor } from './roots/far-cave.ts';
import { ROOT_SPACE, type RootSpace } from './roots/root-space.ts';

export const BEACHED = {
  step: 0.25,
  farthest: 30,
  middleDepth: 0.06,
  room: 3.4,
  river: { half: 2.6, from: 0.35, ashore: 0.9, slants: 0.55 },
} as const;

export function strandedOn(planet: Planet, mooring: Mooring): Mooring {
  const { step, farthest, middleDepth } = BEACHED;
  const sea = seaRadiusOf(planet);
  const ashore = normalize(tangentPart(sub(shoreSideOf(planet, mooring), mooring.up), mooring.up));
  for (let metres = 0; metres < farthest; metres += step) {
    const up = normalize(add(mooring.up, scale(ashore, metres / sea)));
    if (waterDepthAt(planet, up) <= middleDepth) return { up, bow: normalize(tangentPart(ashore, up)) };
  }
  return mooring;
}

export type RiverBerth = Mooring & Required<Pick<Mooring, 'radius'>>;

type Line = ReturnType<RiverLand['netOf']>['lines'][number];

function calmReachOf(line: Line): number | undefined {
  const { half, from } = BEACHED.river;
  const index = line.findIndex((point, at) => at > line.length * from && point.half > half && isCalmAt(line, at));
  return index < 0 ? undefined : index;
}

export function riverBoats({ country, netOf }: Pick<RiverLand, 'country' | 'netOf'>, seed: number): readonly RiverBerth[] {
  const { ashore, slants } = BEACHED.river;
  return netOf(seed).lines.flatMap((line, river): readonly RiverBerth[] => {
    const index = calmReachOf(line);
    if (index === undefined) return [];
    const [here, next] = [line[index]!, line[index + 1]!];
    const radius = country.radius + here.level;
    const middle = directionIn(country, here.at);
    const along = normalize(tangentPart(sub(directionIn(country, next.at), middle), middle));
    const out = scale(cross(along, middle), river % 2 === 0 ? 1 : -1);
    const up = normalize(add(scale(middle, radius), scale(out, here.half + ashore)));
    return [{ up, bow: normalize(tangentPart(sub(out, scale(along, slants)), up)), radius }];
  });
}

type Room = Pick<RootSpace, 'worldOf'>;

function moored({ worldOf }: Room, { at: [x, z], ahead: [ahead, aside], level }: CaveBerth): RiverBerth {
  const lies = worldOf([x, level, z]);
  const up = normalize(lies);
  return { up, bow: normalize(tangentPart(sub(worldOf([x + ahead, level, z + aside]), lies), up)), radius: ROOT_SPACE.radius + level };
}

export const lakeBoat = (room: Room): RiverBerth => moored(room, lakeBerth());

export function boatsByPlaces(room: Room, river: Pick<WaterCourse, 'isLaid' | 'net' | 'plan' | 'bed'> = CAVE_RIVER): readonly (() => RiverBerth)[] {
  return BOATS_BY.map((place) => () => moored(room, (river.isLaid() ? berthBy(place, river) : undefined) ?? { at: place, ahead: [1, 0], level: farFloor(...place) }));
}

export const clearOfBerths = (berths: readonly RiverBerth[]) => (up: Vec3, metres: number): boolean =>
  berths.every((berth) => distanceBetween(berth.up, up) * berth.radius > BEACHED.room + metres);
