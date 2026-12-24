/** @central Which meteorites a picture needs, and how finely. Rocks travel in families, so each family is judged whole, by one ball around all of its rocks: families below the horizon or beside the picture are not drawn, and only those that look large get a finer mesh. */
import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { type FarRock, farRocks } from '../world/far-rocks.ts';
import { alongAt, METEORITE_COUNT, METEORITES, strandPlace } from '../world/meteorites.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import { HIDDEN, type Run, runsWhere } from './runs.ts';

export const METEORITE_DETAIL = { finerFrom: [0.012, 0.05], bridges: 3, keepsWithin: 300, partedWithin: 1350, bulges: 2.5 } as const;

export interface RockFamily {
  readonly offset: number;
  readonly start: number;
  readonly height: number;
  readonly radius: number;
  readonly reach: number;
  readonly isBoulders: boolean;
}

function familyOf(rocks: readonly FarRock[]): RockFamily {
  const [{ number, drifts }] = rocks as [FarRock];
  const middle = (values: readonly number[]): number => (Math.min(...values) + Math.max(...values)) / 2;
  const radius = Math.max(...rocks.map((rock) => rock.radius));
  const straddles = Math.abs(drifts) < METEORITES.familySpreadMetres;
  return { offset: drifts, start: middle(rocks.map(({ start }) => start)), height: middle(rocks.map(({ height }) => height)), radius, reach: (straddles ? METEORITE_DETAIL.partedWithin : METEORITE_DETAIL.keepsWithin) + radius * METEORITE_DETAIL.bulges, isBoulders: number < METEORITES.boulders };
}

export function rockFamilies(): readonly RockFamily[] {
  const rocks = farRocks();
  return Array.from({ length: Math.ceil(METEORITE_COUNT / METEORITES.familyOf) }, (_, family) => familyOf(rocks.slice(family * METEORITES.familyOf, (family + 1) * METEORITES.familyOf)));
}

export function familyPlaces({ offset, start, height, reach }: RockFamily, seconds: number): readonly Vec3[] {
  const along = alongAt(offset, start, seconds);
  const isSplitByTheEnds = Math.abs(along) > METEORITES.reachMetres - reach;
  const otherEnd = along - Math.sign(along) * 2 * METEORITES.reachMetres;
  return (isSplitByTheEnds ? [along, otherEnd] : [along]).map((place) => strandPlace(offset, place, height));
}

export interface Outlook {
  readonly camera: Vec3;
  readonly viewProjection: ArrayLike<number>;
  readonly seconds: number;
}

export function meteoritesSeen(families: readonly RockFamily[], { camera, viewProjection, seconds }: Outlook): readonly Run[] {
  const planes = sidePlanes(viewProjection);
  const levelAt = (index: number): number => {
    const family = families[index]!;
    const seen = familyPlaces(family, seconds).filter((at) => sphereTouches(planes, at, family.reach) && isOverHorizon(camera, at, family.reach));
    if (seen.length === 0) return HIDDEN;
    if (!family.isBoulders) return 0;
    const looks = family.radius / Math.max(1, Math.min(...seen.map((at) => distanceBetween(at, camera))) - family.reach);
    return METEORITE_DETAIL.finerFrom.filter((from) => looks >= from).length;
  };
  return runsWhere(families.length, levelAt, METEORITE_DETAIL.bridges).map(({ first, count, level }) => {
    const from = first * METEORITES.familyOf;
    return { first: from, count: Math.min(count * METEORITES.familyOf, METEORITE_COUNT - from), level };
  });
}
