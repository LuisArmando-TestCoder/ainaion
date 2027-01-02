/** @central Lets what was chosen for a lens stand while the lens hardly moves. Choosing among thousands of plants costs milliseconds a picture, and while somebody stands, or only breathes, the answer stays the same. So a list is chosen for a slightly wider lens: every side is turned outward by `turns` and moved back by `metres`, and for as long as the lens has gone no farther than that, nothing can come into view that the list does not hold. Keep one look for every eye, since the mirror and the main picture take turns. */
import { aheadPlane, type Plane } from '../math/frustum.ts';
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { sidesSeen, type ViewingLens } from './in-view.ts';

export interface Slack {
  readonly metres: number;
  readonly turns: number;
}

export const STEADY_LOOK = { ownEye: { metres: 0.12, turns: 0.015 }, mirror: { metres: 0.4, turns: 0.03 } } as const satisfies Record<string, Slack>;

export interface SteadyLook {
  readonly eye: Vec3;
  readonly sides: readonly Plane[];
  readonly planes: readonly Plane[];
  readonly slack: Slack;
}

const normalOf = ([x, y, z]: Plane): Vec3 => [x, y, z];

export function widened(side: Plane, eye: Vec3, ahead: Vec3, { metres, turns }: Slack): Plane {
  const inward = normalOf(side);
  const onward = normalize(sub(ahead, scale(inward, dot(ahead, inward))));
  const open = add(scale(inward, Math.cos(turns)), scale(onward, Math.sin(turns)));
  return [...open, dot(inward, eye) + side[3] - dot(open, eye) + metres];
}

export function steadyLook(lens: ViewingLens, slack: Slack): SteadyLook {
  const sides = sidesSeen(lens);
  const ahead = normalOf(aheadPlane(lens.viewProjection));
  return { eye: lens.camera, sides, slack, planes: sides.map((side) => widened(side, lens.camera, ahead, slack)) };
}

export function stillHolds({ eye, sides, slack }: SteadyLook, lens: ViewingLens): boolean {
  if (distanceBetween(eye, lens.camera) > slack.metres) return false;
  const leastAlike = Math.cos(slack.turns);
  return sidesSeen(lens).every((side, index) => dot(normalOf(side), normalOf(sides[index]!)) >= leastAlike);
}
