/** @central How a flock surrounds a large creature. Every butterfly takes a seat somewhere along the creature's limbs, more of them where a limb is long or stout, and circles that limb at its own distance while the seat streams slowly along it. The wish it returns carries the creature's own walk, so the ring moves with the body. */
import { add, cross, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Rng } from '../../rng/rng.ts';
import { NIGHTWING_ORBIT } from './plan.ts';
import type { Room } from './rooms.ts';

export interface Host {
  readonly limbs: readonly Room[];
  readonly drift: Vec3;
  readonly draws: number;
  readonly startles: number;
}

export interface Seat {
  readonly limb: number;
  readonly along: number;
  readonly clearance: number;
}

const roomRound = ({ from, to, fromRadius, toRadius }: Room): number => length(sub(to, from)) + NIGHTWING_ORBIT.likesGirth * (fromRadius + toRadius);

export function seatsAround({ limbs }: Host, count: number, rng: Rng): readonly Seat[] {
  const whole = limbs.reduce((sum, limb) => sum + roomRound(limb), 0);
  const [nearest, farthest] = NIGHTWING_ORBIT.clearance;
  return Array.from({ length: count }, () => {
    let left = rng() * whole;
    const limb = limbs.findIndex((each) => (left -= roomRound(each)) <= 0);
    return { limb: Math.max(0, limb), along: rng(), clearance: nearest + (farthest - nearest) * rng() ** 2 };
  });
}

interface Spot {
  readonly at: Vec3;
  readonly axis: Vec3;
  readonly far: number;
}

function spotOf({ limb, along, clearance }: Seat, { limbs }: Host, now: number): Spot {
  const { from, to, fromRadius, toRadius } = limbs[limb]!;
  const there = Math.abs(((along + now * NIGHTWING_ORBIT.streamsAlong) % 1) * 2 - 1);
  return { at: mix(from, to, there), axis: normalize(sub(to, from)), far: fromRadius + (toRadius - fromRadius) * there + clearance };
}

export function orbitWish(place: Vec3, seat: Seat, host: Host, now: number): Vec3 {
  const { at, axis, far } = spotOf(seat, host, now);
  const offset = sub(place, at);
  const along = dot(offset, axis);
  const outward = sub(offset, scale(axis, along));
  const away = length(outward);
  const out = normalize(outward);
  const wish = add(add(scale(cross(axis, out), NIGHTWING_ORBIT.circles), scale(out, (far - away) * NIGHTWING_ORBIT.closesIn)), scale(axis, -along * NIGHTWING_ORBIT.closesIn));
  const speed = length(wish);
  return add(speed > NIGHTWING_ORBIT.rushes ? scale(wish, NIGHTWING_ORBIT.rushes / speed) : wish, host.drift);
}

export function seatedAt(seat: Seat, host: Host, turn: number): Vec3 {
  const { at, axis, far } = spotOf(seat, host, 0);
  const side = normalize(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  return add(at, add(scale(side, Math.cos(turn) * far), scale(cross(axis, side), Math.sin(turn) * far)));
}
