/** @central The one answer to "can this be seen?". A ball counts as seen while any part of it may show anywhere in a picture, never only while the middle of the picture or a single line of sight meets it. `inPicture` asks the four sides of one lens, `seenBy` also lets the planet hide what lies past its horizon, and `seenByAny` asks every lens that is looking: the camera, the ones beyond portals and the one under the water. */
import { aheadPlane, type ScreenPart, sidePlanes, sphereTouches } from '../math/frustum.ts';
import type { Vec3 } from '../math/vec3.ts';
import { isOverHorizon } from './over-horizon.ts';

export type SeesBall = (middle: Vec3, reach: number) => boolean;

export interface ViewingLens {
  readonly viewProjection: ArrayLike<number>;
  readonly camera: Vec3;
}

export function inPicture(viewProjection: ArrayLike<number>, part?: ScreenPart): SeesBall {
  const planes = [...sidePlanes(viewProjection, part), aheadPlane(viewProjection)];
  return (middle, reach) => sphereTouches(planes, middle, reach);
}

export function seenBy({ viewProjection, camera }: ViewingLens, part?: ScreenPart): SeesBall {
  const isInPicture = inPicture(viewProjection, part);
  return (middle, reach) => isInPicture(middle, reach) && isOverHorizon(camera, middle, reach);
}

export function seenByAny(lenses: readonly ViewingLens[]): SeesBall {
  const each = lenses.map((lens) => seenBy(lens));
  return (middle, reach) => each.some((sees) => sees(middle, reach));
}
