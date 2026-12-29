/** @central Where the rivers of the one simulator are in the world, and where they fall. A `RunningWater` is a net together with the space it runs in: the open land bends it round a planet, a cave turns it with the root space. Whoever hears, sees or floats by it then needs only this and never asks which kind of land it is. A net that nobody has found yet is `undefined`, so a listener never sets the search off. */
import { normalize, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { RiverNet, RiverPoint } from './river-net.ts';
import type { Trickle } from './water-course.ts';

export interface RunningWater {
  readonly net: () => RiverNet | undefined;
  readonly pours?: () => readonly Trickle[];
  readonly placeOf: (point: Pick<RiverPoint, 'at' | 'level'>) => Vec3;
}

export interface RiverFalling {
  readonly lip: Vec3;
  readonly foot: Vec3;
  readonly toward: Vec3;
  readonly half: number;
  readonly drop: number;
  readonly speed: number;
  readonly deep: number;
  readonly pool: { readonly level: number; readonly half: number; readonly deep: number };
}

const POOL_POINTS = 6;
const POURED = { speed: 1, deep: 0.5 } as const;

const levelWay = (from: Vec3, to: Vec3): Vec3 => normalize(tangentPart(sub(to, from), normalize(from)));

const poured = ({ lip: [x, y, z], foot: [footX, footY, footZ], half }: Required<Trickle>, placeOf: RunningWater['placeOf']): RiverFalling => {
  const [lip, foot] = [placeOf({ at: [x, z], level: y }), placeOf({ at: [footX, footZ], level: footY })];
  return { lip, foot, toward: levelWay(lip, foot), half, drop: y - footY, speed: POURED.speed, deep: POURED.deep, pool: { level: footY, half, deep: POURED.deep } };
};

export function fallsIn({ net, pours = () => [], placeOf }: RunningWater): readonly RiverFalling[] {
  const found = net();
  if (!found) return [];
  const great = pours().flatMap(({ half, ...ends }) => (half === undefined ? [] : [poured({ ...ends, half }, placeOf)]));
  return [...great, ...found.falls.map(({ river, lip, drop }) => {
    const line = found.lines[river]!;
    const [top, bottom] = [line[lip]!, line[lip + 1]!];
    const pool = line.slice(lip + 1, lip + 1 + POOL_POINTS).reduce((widest, point) => (point.half > widest.half ? point : widest));
    const [over, foot] = [placeOf(top), placeOf(bottom)];
    return { lip: over, foot, toward: levelWay(over, foot), half: top.half, drop, speed: top.speed, deep: top.deep, pool: { level: bottom.level, half: pool.half, deep: pool.deep } };
  })];
}
