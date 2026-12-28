/** @central Packs everything that casts a sun shadow into one uniform, in the order the WGSL struct in shaders/casters.wgsl.ts declares it. */
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { FAN_FLOATS, FANS_A_SIDE, fanSectors, GLIDER, GLIDER_ROW } from '../world/glider.ts';
import { CASTERS } from './shaders/casters.wgsl.ts';

export interface CastingCapsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
}

export type CastingBody = readonly CastingCapsule[];

const VEC4 = 4;
const PAIR = 2 * VEC4;
const SHADE = 3 * VEC4;
const SHADES_AT = VEC4;
const GROUPS_AT = SHADES_AT + CASTERS.sanctuaries * SHADE;
const CAPSULES_AT = GROUPS_AT + CASTERS.mostGroups * PAIR;
const SAIL_AT = CAPSULES_AT + CASTERS.mostCapsules * PAIR;
const SAIL_FLOATS = 3 * VEC4 + FANS_A_SIDE * FAN_FLOATS;
export const CASTER_FLOATS = SAIL_AT + SAIL_FLOATS;
const SAIL = { reach: 3.1, shownFrom: 0.2, wholeFrom: 0.5 } as const;

export interface Bounds {
  readonly centre: Vec3;
  readonly radius: number;
}

export function boundsOfBody(body: CastingBody): Bounds {
  const ends = body.flatMap(({ from, to, fromRadius, toRadius }) => [{ at: from, radius: fromRadius }, { at: to, radius: toRadius }]);
  const centre = scale(ends.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / Math.max(1, ends.length));
  return { centre, radius: ends.reduce((reach, { at, radius }) => Math.max(reach, distanceBetween(at, centre) + radius), 0) };
}

export interface CastingRod {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
}

export const rodsCasting = (rods: readonly CastingRod[]): readonly CastingBody[] => (rods.length === 0 ? [] : [rods.map(({ from, to, radius }) => ({ from, to, fromRadius: radius, toRadius: radius }))]);

export interface CastingSanctuary {
  readonly up: Vec3;
  readonly east: Vec3;
  readonly north: Vec3;
  readonly lift: number;
  readonly gone: number;
}

export function packShade(slot: number, sanctuary: CastingSanctuary | undefined, out: Float32Array): void {
  const at = SHADES_AT + slot * SHADE;
  if (!sanctuary) out.fill(0, at, at + SHADE);
  else out.set([...sanctuary.up, sanctuary.lift, ...sanctuary.east, sanctuary.gone, ...sanctuary.north, 1], at);
}

export function packBodyCasters(bodies: readonly CastingBody[], out: Float32Array): void {
  let packed = 0;
  let groups = 0;
  for (const body of bodies) {
    if (groups === CASTERS.mostGroups || packed + body.length > CASTERS.mostCapsules) break;
    const bounds = boundsOfBody(body);
    const isLarge = bounds.radius > CASTERS.largeFrom;
    out.set([...bounds.centre, bounds.radius, packed, body.length, isLarge ? CASTERS.largeFarthest : CASTERS.farthest, isLarge ? CASTERS.largeSeenWithin : CASTERS.seenWithin], GROUPS_AT + groups * PAIR);
    body.forEach((capsule, index) => out.set([...capsule.from, capsule.fromRadius, ...capsule.to, capsule.toRadius], CAPSULES_AT + (packed + index) * PAIR));
    packed += body.length;
    groups += 1;
  }
  out[0] = groups;
}

export function widestCaster(packed: ArrayLike<number>): number {
  return Array.from({ length: packed[0]! }, (_, group) => packed[GROUPS_AT + group * PAIR + 3]!).reduce((widest, radius) => Math.max(widest, radius), 0);
}

export const firstCaster = (packed: ArrayLike<number>): number => (packed[0]! > 0 ? packed[GROUPS_AT + 3]! : 0);

export function packSail(row: Float32Array | undefined, out: Float32Array): void {
  const spread = row && row[GLIDER_ROW.shown]! > 0 ? row[GLIDER_ROW.spread]! : 0;
  const strength = Math.min(1, Math.max(0, (spread - SAIL.shownFrom) / (SAIL.wholeFrom - SAIL.shownFrom)));
  if (!row || strength <= 0) {
    out.fill(0, SAIL_AT, SAIL_AT + SAIL_FLOATS);
    return;
  }
  out.set([...row.subarray(GLIDER_ROW.turn, GLIDER_ROW.turn + VEC4), ...row.subarray(GLIDER_ROW.at, GLIDER_ROW.at + 3), strength, SAIL.reach, Math.tan(GLIDER.dihedral) * strength, row[GLIDER_ROW.load]!, row[GLIDER_ROW.pace]!], SAIL_AT);
  fanSectors(spread).forEach((sector, index) => out.set(sector, SAIL_AT + 3 * VEC4 + index * FAN_FLOATS));
}
