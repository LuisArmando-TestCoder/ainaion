/** @central Finds where a land comes down to a water, and which way to look there. It knows neither the land nor the water nor the planet: `inside` says how many metres a spot lies within the land, `metresFromWater` how far it is from the water and is negative in it, and `isFree` whether anything else stands there already. So one finder serves a wood by a lake, dunes by a sea or whatever a recipe brings next. `view` holds how far from the water one stands, how deep in the land the spot has to be and how far the eye turns from the open water back to the land. */
import { mappedPatiently, type Patient } from '../math/patience.ts';
import { add, cross, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { FULL_TURN } from './turns.ts';

export const SHORE_VIEW = { stands: [14, 40], looksOver: 80, turnsToLand: 0.7, insideFrom: 8, bearings: 12, stride: 32 } as const;

export interface ShoreView {
  readonly stands: readonly [nearest: number, farthest: number];
  readonly looksOver: number;
  readonly turnsToLand: number;
  readonly insideFrom: number;
  readonly bearings: number;
  readonly stride: number;
}

export interface ShoreLand {
  readonly radius: number;
  readonly ahead: Vec3;
  readonly inside: (up: Vec3) => number;
  readonly metresFromWater: (up: Vec3) => number;
  readonly isFree: (up: Vec3) => boolean;
}

export interface Shore {
  readonly up: Vec3;
  readonly toward: Vec3;
  readonly worth: number;
}

export interface Looking {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly metres: number;
  readonly radius: number;
  readonly bearings: number;
}

const moved = (up: Vec3, way: Vec3, metres: number, radius: number): Vec3 => normalize(add(scale(up, radius), scale(way, metres)));

export function wayToLeast({ up, ahead, metres, radius, bearings }: Looking, measure: (spot: Vec3) => number): Vec3 {
  const east = normalize(tangentPart(ahead, up));
  const north = cross(up, east);
  const ways = Array.from({ length: bearings }, (_, index) => {
    const turn = (FULL_TURN * index) / bearings;
    return add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
  });
  const measured = ways.map((way) => measure(moved(up, way, metres, radius)));
  return ways[measured.indexOf(Math.min(...measured))]!;
}

function lookOver(up: Vec3, { radius, ahead, inside, metresFromWater }: ShoreLand, { looksOver, turnsToLand, bearings }: ShoreView): Vec3 {
  const toWater = wayToLeast({ up, ahead, metres: looksOver, radius, bearings }, metresFromWater);
  const along = cross(up, toWater);
  const back = scale(along, -1);
  const insideAt = (way: Vec3): number => inside(moved(up, way, looksOver, radius));
  return normalize(add(toWater, scale(insideAt(along) > insideAt(back) ? along : back, turnsToLand)));
}

export function* shoresPatiently(land: ShoreLand, spots: readonly Vec3[], view: ShoreView = SHORE_VIEW): Patient<readonly Shore[]> {
  const [nearest, farthest] = view.stands;
  return (yield* mappedPatiently(spots, (up): readonly Shore[] => {
    const metres = land.metresFromWater(up);
    if (metres < nearest || metres > farthest) return [];
    const worth = land.inside(up);
    return worth > view.insideFrom && land.isFree(up) ? [{ up, toward: lookOver(up, land, view), worth }] : [];
  }, view.stride)).flat();
}
