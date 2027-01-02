/** @central How the skull mask sits on a head. Its eyes are laid on the eyes of the body (`Physique.face`), so it fits any body that says where its eyes are. `maskFit` is where it lies in the rest pose, in metres; `maskOnHead` carries that along with the bone of the head, which is all that ever moves it. `underMask` presses what of a head would stick out through it, hair above all, in behind it. `maskBodyOn` is the mask as something touches it: the closed skin of its plain shape, which the picture never leaves by more than half a centimetre, laid the first time something comes near. */
import { BODIES, type BodyName } from '../body/bodies.ts';
import { FIGURE_BONES } from '../body/figure-rig.ts';
import { type LayeredBody, skinOf } from '../mappings/collision/index.ts';
import { carved } from '../mappings/geometry/index.ts';
import { DUAL_QUATERNION_FLOATS, type DualQuaternion, type Quaternion, rotateByQuaternion, transformByDualQuaternion } from '../math/dual-quaternion.ts';
import { add, scale, sub, type Vec3 } from '../math/vec3.ts';
import { behindMask, SKULL_MASK, SKULL_MASK_CARVING } from './skull-mask.ts';

export const MASK_FIT = { eyesBefore: 0.079, pressedWithin: 0.2 } as const;

export interface MaskFit {
  readonly at: Vec3;
  readonly size: number;
}

export interface MaskPlace extends MaskFit {
  readonly turn: Quaternion;
}

export function maskFit(body: BodyName): MaskFit {
  const { eyes, size } = BODIES[body].face;
  return { at: sub(eyes, [0, 0, MASK_FIT.eyesBefore * size]), size };
}

const HEAD_AT = FIGURE_BONES.indexOf('head') * DUAL_QUATERNION_FLOATS;

export function maskOnHead(body: BodyName, bones: Float32Array): MaskPlace {
  const four = (from: number): Quaternion => [bones[from]!, bones[from + 1]!, bones[from + 2]!, bones[from + 3]!];
  const head: DualQuaternion = { real: four(HEAD_AT), dual: four(HEAD_AT + 4) };
  const { at, size } = maskFit(body);
  return { turn: head.real, at: transformByDualQuaternion(head, at), size };
}

export function underMask(body: BodyName, positions: Float32Array): Float32Array {
  const { at, size } = maskFit(body);
  const metres = size * SKULL_MASK.worn;
  const pressed = positions.slice();
  for (let from = 0; from < pressed.length; from += 3) {
    const off: Vec3 = [pressed[from]! - at[0], pressed[from + 1]! - at[1], pressed[from + 2]! - at[2]];
    if (Math.hypot(...off) < MASK_FIT.pressedWithin) pressed.set(add(at, scale(behindMask(scale(off, 1 / metres)), metres)), from);
  }
  return pressed;
}

let felt: LayeredBody | undefined;

function maskFlesh(): LayeredBody {
  if (felt) return felt;
  const corners = carved(SKULL_MASK_CARVING).plain();
  const drawn = { metres: Float32Array.from(corners.flatMap(({ at }) => at)), floats: 3, triangles: Uint32Array.from(corners, (_, corner) => corner), facing: (corner: number) => corners[corner]!.normal };
  felt = skinOf(drawn, { from: 0, to: corners.length });
  return felt;
}

export function maskBodyOn({ turn, at, size }: MaskPlace): LayeredBody {
  const { middle, reach, outside } = maskFlesh();
  const metres = size * SKULL_MASK.worn;
  const back: Quaternion = [-turn[0], -turn[1], -turn[2], turn[3]];
  return {
    middle: add(at, rotateByQuaternion(turn, scale(middle, metres))),
    reach: reach * metres,
    outside: (spot, within) => outside(scale(rotateByQuaternion(back, sub(spot, at)), 1 / metres), within / metres) * metres,
  };
}
