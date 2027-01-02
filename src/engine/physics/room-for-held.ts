/** @central How a solid thing that someone carries stays out of their own flesh. The thing is a body of mappings/collision in its own frame, the flesh is round limbs. `roomBetween` is how many metres lie between the two, less than nothing where they meet. `leastGiving` finds how far something must give way, and no farther, until there is room: the thing may be pushed out, or an arm may swing aside; whoever asks says what giving way means. HELD_ROOM says how much room is enough and how finely it is sought. */
import type { Capsule } from '../body/shapes.ts';
import type { LayeredBody } from '../mappings/collision/index.ts';
import { foundIn, type Pose } from '../math/pose.ts';
import { add, distanceBetween, mix, rotateAround, sub, type Vec3 } from '../math/vec3.ts';

export const HELD_ROOM = { clear: 0.004, strides: 12, halvings: 5, alongLimb: 3 } as const;

export function roomBetween(solid: LayeredBody, placed: Pose, limbs: readonly Capsule[], enough: number): number {
  const reach = solid.reach * placed.size;
  const shares = Array.from({ length: HELD_ROOM.alongLimb }, (_, index) => index / (HELD_ROOM.alongLimb - 1));
  return limbs.reduce((least, { from, to, radiusFrom, radiusTo }) => {
    const [start, end] = [foundIn(placed, from), foundIn(placed, to)];
    const farthest = reach + Math.max(radiusFrom, radiusTo) + distanceBetween(from, to) / 2 + enough;
    if (distanceBetween(mix(start, end, 0.5), solid.middle) * placed.size > farthest) return least;
    return shares.reduce((nearest, share) => {
      const radius = radiusFrom + (radiusTo - radiusFrom) * share;
      return Math.min(nearest, solid.outside(mix(start, end, share), (radius + enough) / placed.size) * placed.size - radius);
    }, least);
  }, enough);
}

export function leastGiving(roomAt: (giving: number) => number, most: number): number {
  const { clear, strides, halvings } = HELD_ROOM;
  let [best, widest] = [0, -Infinity];
  for (let stride = 0; stride <= strides; stride++) {
    const giving = (most * stride) / strides;
    const room = roomAt(giving);
    if (room > widest) [best, widest] = [giving, room];
    if (room < clear) continue;
    if (stride === 0) return 0;
    let [tight, free] = [(most * (stride - 1)) / strides, giving];
    for (let halving = 0; halving < halvings; halving++) {
      const middle = (tight + free) / 2;
      if (roomAt(middle) < clear) tight = middle;
      else free = middle;
    }
    return free;
  }
  return best;
}

export const swungAbout = (at: Vec3, pivot: Vec3, axis: Vec3, angle: number): Vec3 => add(pivot, rotateAround(sub(at, pivot), axis, angle));

export const limbsSwung = (limbs: readonly Capsule[], pivot: Vec3, axis: Vec3, angle: number): readonly Capsule[] => limbs.map((limb) => ({ ...limb, from: swungAbout(limb.from, pivot, axis, angle), to: swungAbout(limb.to, pivot, axis, angle) }));
