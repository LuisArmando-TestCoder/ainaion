/** @central The parts a giant is seen by: round every bone one ball that holds all the skin hanging on it, carried by that bone as the skin is. A wing spread far out does not make the whole giant as wide as its wings in every direction, so a giant is drawn only while a part of it touches the edges of a picture. */
import { DUAL_QUATERNION_FLOATS, type DualQuaternion, transformByDualQuaternion } from '../../math/dual-quaternion.ts';
import { type PartSpot, partsRound } from '../../math/parts-seen.ts';
import { SKIN_VERTEX } from '../../math/skinned-mesh.ts';
import { scale, type Vec3 } from '../../math/vec3.ts';
import type { GiantAsset } from './rig.ts';

export const SKIN_PARTS = { holdsFrom: 48, spare: 0.012 } as const;

function* skinOf({ vertices }: Pick<GiantAsset, 'vertices'>): Generator<PartSpot> {
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const shareAt = (at: number): number => view.getInt16(at, true) / SKIN_VERTEX.placeScale;
  for (let from = 0; from < vertices.length; from += SKIN_VERTEX.bytes) {
    for (let slot = 0; slot < SKIN_VERTEX.influences; slot++) {
      if (vertices[from + SKIN_VERTEX.weights + slot]! < SKIN_PARTS.holdsFrom) continue;
      yield { part: vertices[from + SKIN_VERTEX.joints + slot]!, at: [shareAt(from), shareAt(from + 2), shareAt(from + 4)], stirs: SKIN_PARTS.spare };
    }
  }
}

const boneIn = (bones: Float32Array, bone: number): DualQuaternion => {
  const [first, half] = [bone * DUAL_QUATERNION_FLOATS, DUAL_QUATERNION_FLOATS / 2];
  return { real: [...bones.subarray(first, first + half)], dual: [...bones.subarray(first + half, first + 2 * half)] } as unknown as DualQuaternion;
};

export function createSkinParts(asset: Pick<GiantAsset, 'vertices'>): (bones: Float32Array, height: number, sees: (middle: Vec3, reach: number) => boolean) => boolean {
  const { parts } = partsRound(() => skinOf(asset));
  return (bones, height, sees) => parts.some(({ part, middle, reach }) => sees(transformByDualQuaternion(boneIn(bones, part), scale(middle, height)), reach * height));
}
