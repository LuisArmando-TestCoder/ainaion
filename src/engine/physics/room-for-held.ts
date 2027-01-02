/** @central How a solid thing that someone carries stays out of their own flesh. The thing is a body of mappings/collision in its own frame, the flesh is round limbs. `roomBetween` is how many metres lie between the two, less than nothing where they meet. `leastGiving` finds how far something must give way until there is room, and no farther: the thing may be pushed out, or an arm may swing aside; whoever asks says what giving way means, and by `lever` how many metres one unit of it moves the thing at most. It begins `from` the answer of the step before. What lacks so many metres of room cannot have it before it has moved as far, and what has more than enough may come back as far without asking again, so one or two questions a step keep up with a body that runs. HELD_ROOM says how much room is enough, how much may lack of it, how far the thing looks round itself, which is also the most it comes back in one step, and how short a stride and how many of them are worth a question. */
import type { Capsule } from '../body/shapes.ts';
import type { LayeredBody } from '../mappings/collision/index.ts';
import { foundIn, type Pose } from '../math/pose.ts';
import { distanceBetween, mix, type Vec3 } from '../math/vec3.ts';

export const HELD_ROOM = { clear: 0.004, lacks: 0.0005, looks: 0.024, stride: 0.001, strides: 16, alongLimb: 3 } as const;

const SHARES = Array.from({ length: HELD_ROOM.alongLimb }, (_, index) => index / (HELD_ROOM.alongLimb - 1));

export function roomBetween(solid: LayeredBody, placed: Pose, limbs: readonly Capsule[], enough: number): number {
  const beyond = (at: Vec3, radius: number): number => solid.outside(at, (radius + enough) / placed.size) * placed.size - radius;
  return limbs.reduce((least, { from, to, radiusFrom, radiusTo }) => {
    const roundIt = Math.max(radiusFrom, radiusTo) + distanceBetween(from, to) / 2;
    if (beyond(foundIn(placed, mix(from, to, 0.5)), roundIt) >= least) return least;
    const [start, end] = [foundIn(placed, from), foundIn(placed, to)];
    return SHARES.reduce((nearest, share) => Math.min(nearest, beyond(mix(start, end, share), radiusFrom + (radiusTo - radiusFrom) * share)), least);
  }, enough);
}

export interface GivingWay {
  readonly from: number;
  readonly most: number;
  readonly lever?: number;
}

export function leastGiving(roomAt: (giving: number) => number, { from, most, lever = 1 }: GivingWay): number {
  const { clear, lacks, stride, strides } = HELD_ROOM;
  let [best, widest, giving] = [from, -Infinity, from];
  for (let asked = 0; asked < strides; asked++) {
    const room = roomAt(giving);
    if (room >= clear - lacks) return Math.max(0, giving - Math.max(0, room - clear) / lever);
    if (room > widest) [best, widest] = [giving, room];
    if (giving >= most) return best;
    giving = Math.min(most, giving + Math.max(stride, clear - room) / lever);
  }
  return best;
}
