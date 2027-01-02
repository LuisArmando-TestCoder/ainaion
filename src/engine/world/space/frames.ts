/** @central The frames of space. Every planet one can walk on carries a frame of its own, with the middle of that planet at nought, so a place near it stays exact however far away the planet hangs. A `SpacePlace` names its frame beside its metres. Its type carries the name too, so the compiler refuses to mix places from two planets. The frames are only shifted and never turned, so a direction is the same in all of them. Which planets there are is told by whoever draws the chart of a space (star-map.ts). */
import type { Vec3 } from '../../math/vec3.ts';

export interface SpacePlace<Frame extends string> {
  readonly frame: Frame;
  readonly at: Vec3;
}

export const spacePlace = <Frame extends string>(frame: Frame, at: Vec3): SpacePlace<Frame> => ({ frame, at });
