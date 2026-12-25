/** @central How a giant of any size reaches the picture: one dual quaternion per bone, which turns the skin at rest and carries it to where the bone is. */
import { DUAL_QUATERNION_FLOATS, dualQuaternionFromTurn, rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { turnToBasis } from '../../math/quaternion.ts';
import { scale, sub } from '../../math/vec3.ts';
import type { Carriage } from '../monster.ts';
import type { PlacedGiant } from './body.ts';
import type { GiantAsset } from './rig.ts';

export function packGiantBones({ bones }: Pick<GiantAsset, 'bones'>, { places, turns }: PlacedGiant, height: number, out: Float32Array): Float32Array {
  turns.forEach((turn, bone) => {
    const { real, dual } = dualQuaternionFromTurn(turn, sub(places[bone]!, scale(rotateByQuaternion(turn, bones[bone]!.at), height)));
    out.set(real, bone * DUAL_QUATERNION_FLOATS);
    out.set(dual, bone * DUAL_QUATERNION_FLOATS + 4);
  });
  return out;
}

export function carriedGiant({ places, turns }: PlacedGiant, { point, direction }: Carriage): PlacedGiant {
  return {
    places: places.map(point),
    turns: turns.map((turn) => turnToBasis(direction(rotateByQuaternion(turn, [1, 0, 0])), direction(rotateByQuaternion(turn, [0, 1, 0])), direction(rotateByQuaternion(turn, [0, 0, 1])))),
  };
}
