/** @central How a flock surrounds a large creature. Every butterfly takes a seat somewhere on the creature's body, more of them where a part is big, and keeps its own distance from the skin that is nearest to it, whichever part that is. Along the skin it streams round the length of its seat, so it follows wings and legs as they are and never cuts through them. The wish it returns carries the creature's own walk, so the ring moves with the body. */
import type { Block, Blocks, Nearest } from '../../math/blocks.ts';
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { Rng } from '../../rng/rng.ts';
import { NIGHTWING_ORBIT } from './plan.ts';

export interface Host {
  readonly middle: Vec3;
  readonly reach: number;
  readonly drift: Vec3;
  readonly draws: number;
  readonly startles: number;
  readonly blocks: () => readonly Block[];
}

export interface Seat {
  readonly block: number;
  readonly along: number;
  readonly clearance: number;
}

const roomOn = ({ half, round }: Block): number => half[0] + half[1] + 2 * round;
const atMost = (wish: Vec3, most: number): Vec3 => (length(wish) > most ? scale(wish, most / length(wish)) : wish);

export function seatsOn(blocks: readonly Block[], count: number, rng: Rng): readonly Seat[] {
  const whole = blocks.reduce((sum, block) => sum + roomOn(block), 0);
  const [nearest, farthest] = NIGHTWING_ORBIT.clearance;
  return Array.from({ length: count }, () => {
    let left = rng() * whole;
    const block = blocks.findIndex((each) => (left -= roomOn(each)) <= 0);
    return { block: Math.max(0, block), along: rng(), clearance: nearest + (farthest - nearest) * rng() ** 2 };
  });
}

function spotOf({ block, along }: Seat, { each }: Blocks, now: number): Vec3 {
  const { centre, axes, half } = each[block]!;
  const there = Math.abs(((along + now * NIGHTWING_ORBIT.streamsAlong) % 1) * 2 - 1) * 2 - 1;
  return add(centre, scale(axes[0], half[0] * there));
}

export function orbitWish(place: Vec3, seat: Seat, body: Blocks, skin: Nearest | undefined, drift: Vec3, now: number): Vec3 {
  const toSeat = sub(spotOf(seat, body, now), place);
  if (!skin) return add(scale(normalize(toSeat), NIGHTWING_ORBIT.rushes), drift);
  const axis = body.each[seat.block]!.axes[0];
  const out = body.wayOut(place, skin.block);
  const round = scale(cross(axis, out), NIGHTWING_ORBIT.circles);
  const keep = scale(out, (seat.clearance - skin.gap) * NIGHTWING_ORBIT.closesIn);
  const along = scale(axis, dot(toSeat, axis) * NIGHTWING_ORBIT.closesIn);
  const strayed = Math.max(0, 1 - NIGHTWING_ORBIT.strays / Math.max(length(toSeat), NIGHTWING_ORBIT.strays));
  const back = scale(tangentPart(toSeat, out), strayed * NIGHTWING_ORBIT.returns);
  return add(atMost(add(add(round, keep), add(tangentPart(along, out), back)), NIGHTWING_ORBIT.rushes), drift);
}

export function seatedAt(seat: Seat, body: Blocks, turn: number): Vec3 {
  const { axes, half, round } = body.each[seat.block]!;
  const far = Math.max(half[1], half[2]) + round + seat.clearance;
  return add(spotOf(seat, body, 0), add(scale(axes[1], Math.cos(turn) * far), scale(axes[2], Math.sin(turn) * far)));
}
