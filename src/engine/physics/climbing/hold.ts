/** @central What hands and feet can hold on to, whatever it is made of. A `Contact` is one spot of a surface that stays the same spot while the surface moves; `bone` is the one it belongs to and `nowOn` says where it is with the bones of the moment. A `Hide` finds such spots. The skin of a beast (`hide.ts`) and standing stone (`stone.ts`) are the two there are, and climbing cannot tell them apart. */
import type { DualQuaternion } from '../../math/dual-quaternion.ts';
import type { Vec3 } from '../../math/vec3.ts';

export type Bones = readonly DualQuaternion[];

export interface Contact {
  readonly rest: { readonly at: Vec3; readonly normal: Vec3 };
  readonly bone: number;
  readonly nowOn: (bones: Bones) => Touched;
}

export interface Touched {
  readonly contact: Contact;
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly turn: DualQuaternion['real'];
}

export interface Hide {
  readonly farthestRound: number;
  readonly farthestJump: number;
  readonly nearest: (at: Vec3, within: number, bones: Bones, facing: Vec3) => Touched | null;
  readonly isInside: (at: Vec3) => boolean;
  readonly grips?: (root: Touched, moved: Vec3, within: number) => Touched | null;
  readonly beside: (from: Touched, moved: Vec3, within: number, bones: Bones) => Touched | null;
}
