/** @central How a cloth seen from afar goes along with whoever wears it, without being simulated against them. In the shape in which it came to rest every point remembers the limbs it lay nearest to and how near; when those limbs move, it moves with them, and a point that hung free in the air stays with the wearer. So an arm lifts the cloth that lies on it instead of going through it. Everything here is in the wearer's frame. */
import { dot, mix, sub, type Vec3 } from '../../math/vec3.ts';
import type { Limb } from './cloth.ts';

export const CLOTH_RIDES = { most: 3, close: 0.03, free: 0.16 } as const;

export interface Rides {
  readonly limbs: readonly Limb[];
  readonly limb: Int32Array;
  readonly along: Float64Array;
  readonly weight: Float64Array;
}

export function ridesOn(hung: Float64Array, limbs: readonly Limb[]): Rides {
  const { most, close, free } = CLOTH_RIDES;
  const points = hung.length / 3;
  const rides = { limbs, limb: new Int32Array(points * most), along: new Float64Array(points * most), weight: new Float64Array(points * most) };
  for (let point = 0; point < points; point++) {
    const at: Vec3 = [hung[point * 3]!, hung[point * 3 + 1]!, hung[point * 3 + 2]!];
    const near = limbs.map(({ from, to, radiusFrom, radiusTo }, limb) => {
      const run = sub(to, from);
      const along = Math.max(0, Math.min(1, dot(sub(at, from), run) / Math.max(1e-12, dot(run, run))));
      const off = sub(at, mix(from, to, along));
      const clear = Math.max(0, Math.sqrt(dot(off, off)) - radiusFrom - (radiusTo - radiusFrom) * along);
      return { limb, along, pulls: 1 / (clear + close) ** 2 };
    }).sort((one, other) => other.pulls - one.pulls).slice(0, most);
    const all = near.reduce((sum, { pulls }) => sum + pulls, 1 / free ** 2);
    near.forEach(({ limb, along, pulls }, index) => {
      rides.limb[point * most + index] = limb;
      rides.along[point * most + index] = along;
      rides.weight[point * most + index] = pulls / all;
    });
  }
  return rides;
}

export function ridden(hung: Float64Array, { limbs: before, limb, along, weight }: Rides, limbs: readonly Limb[]): Float64Array {
  if (limbs.length !== before.length) return hung;
  const moves = limbs.map(({ from, to }, index) => [sub(from, before[index]!.from), sub(to, before[index]!.to)] as const);
  const at = Float64Array.from(hung);
  for (let ride = 0; ride < limb.length; ride++) {
    const [from, to] = moves[limb[ride]!]!;
    const k = Math.floor(ride / CLOTH_RIDES.most) * 3;
    for (let axis = 0; axis < 3; axis++) at[k + axis]! += (from[axis]! + (to[axis]! - from[axis]!) * along[ride]!) * weight[ride]!;
  }
  return at;
}
