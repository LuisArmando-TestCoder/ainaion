/** @central How the one loose petal of the revealing tree is seen: where it is in the frame of its tree, how far it has opened since it left the crown, and how it leans. */
import type { Vec3 } from '../math/vec3.ts';

export interface PetalShown {
  readonly at: Vec3;
  readonly open: number;
  readonly tilt: number;
}
