/** @central Where boats lie on the still and running water under the plateau, in the metres of the caves: with the bow on a shore and water behind it. `lakeBerth` is on the shore of the lake round the tree of light. `berthBy` finds the calm reach of a river that is nearest to a place, and lands there on the bank that faces the place. A place that shall have a boat is named in BOATS_BY, and whatever grows or is strewn there asks `metresToBerth` and leaves it room. */
import { isCalmAt } from '../rivers/calm-reach.ts';
import type { WaterCourse } from '../rivers/water-course.ts';
import { CAVE_RIVER, FAR_LAKE } from './cave-rivers.ts';
import { STONE_BOAT } from './far-cave.ts';
import type { Spot } from './root-plan.ts';

type Flat = readonly [x: number, z: number];

export const CAVE_BERTHS = { lakeToward: [0.86, 0.5], ashore: 0.7, dry: 0.3, step: 0.25, half: 3, slants: 0.55, within: 60, bare: 2.3 } as const;

export const BOATS_BY: readonly Flat[] = [STONE_BOAT.at];

export interface CaveBerth {
  readonly at: Flat;
  readonly ahead: Flat;
  readonly level: number;
}

const B = CAVE_BERTHS;
const along = ([x, z]: Flat, [ahead, aside]: Flat, metres: number): Flat => [x + ahead * metres, z + aside * metres];
const toward = ([x, z]: Flat, [toX, toZ]: Flat): Flat => [toX - x, toZ - z];
const unit = ([x, z]: Flat): Flat => [x / Math.hypot(x, z), z / Math.hypot(x, z)];

function ashoreFrom(from: Flat, way: Flat, isAshore: (x: number, z: number) => boolean): Flat | undefined {
  for (let metres = 0; metres < B.within; metres += B.step) {
    const at = along(from, way, metres);
    if (isAshore(...at)) return at;
  }
  return undefined;
}

export function lakeBerth(): CaveBerth {
  const ahead = unit(B.lakeToward);
  const from = along(FAR_LAKE.at, ahead, FAR_LAKE.reach / 2);
  return { at: ashoreFrom(from, ahead, (x, z) => CAVE_RIVER.plan.still.past(x, z) >= B.ashore) ?? from, ahead, level: FAR_LAKE.level };
}

export function berthBy(place: Flat, { net, bed, plan }: Pick<WaterCourse, 'net' | 'bed' | 'plan'>): CaveBerth | undefined {
  const reaches = net().lines.flatMap((line) => line.flatMap((point, index) => (point.half > B.half && isCalmAt(line, index) ? [{ point, next: line[index + 1]!, metres: Math.hypot(...toward(point.at, place)) }] : [])));
  for (const { point, next } of reaches.filter(({ metres }) => metres < B.within).sort((one, other) => one.metres - other.metres)) {
    const [x, z] = unit(toward(point.at, next.at));
    const [placeX, placeZ] = toward(point.at, place);
    const side = z * placeX - x * placeZ < 0 ? -1 : 1;
    const out: Flat = [z * side, -x * side];
    const at = ashoreFrom(point.at, out, (...spot) => bed(plan.dry(...spot), ...spot) - point.level >= B.dry);
    if (at && plan.isOpen(at)) return { at, ahead: unit(along(out, [x, z], -B.slants)), level: point.level };
  }
  return undefined;
}

export const riverBerths = (): readonly CaveBerth[] => BOATS_BY.flatMap((place) => berthBy(place, CAVE_RIVER) ?? []);

let known: readonly CaveBerth[] | undefined;

export function metresToBerth([x, y, z]: Spot): number {
  known ??= [lakeBerth(), ...riverBerths()];
  return Math.min(...known.map(({ at, level }) => (Math.abs(y - level) < B.bare ? Math.hypot(x - at[0], z - at[1]) : Infinity)));
}
