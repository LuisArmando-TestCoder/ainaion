/** @central How the skin of a great being lies in memory, and how its bones carry it: a place, a normal, a picture spot, four bones and their four weights to a vertex, 24 bytes in all. The giant and the space whales share this one layout, so whatever touches skin on the CPU reads it here and stands exactly where the picture draws it. */
import { blendDualQuaternions, type DualQuaternion } from './dual-quaternion.ts';

export const SKIN_VERTEX = { bytes: 24, placeScale: 32767, normal: 8, normalScale: 127, joints: 16, weights: 20, weightScale: 255, influences: 4 } as const;

export interface SkinnedMesh {
  readonly places: Float32Array;
  readonly normals: Float32Array;
  readonly joints: Uint8Array;
  readonly weights: Uint8Array;
}

export function* readSkinPatiently(vertices: Uint8Array, metres: number, everyVertices = 4000): Generator<undefined, SkinnedMesh, undefined> {
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const count = vertices.length / SKIN_VERTEX.bytes;
  const mesh = { places: new Float32Array(count * 3), normals: new Float32Array(count * 3), joints: new Uint8Array(count * SKIN_VERTEX.influences), weights: new Uint8Array(count * SKIN_VERTEX.influences) };
  for (let vertex = 0; vertex < count; vertex++) {
    const start = vertex * SKIN_VERTEX.bytes;
    for (let axis = 0; axis < 3; axis++) {
      mesh.places[vertex * 3 + axis] = (view.getInt16(start + axis * 2, true) / SKIN_VERTEX.placeScale) * metres;
      mesh.normals[vertex * 3 + axis] = view.getInt8(start + SKIN_VERTEX.normal + axis) / SKIN_VERTEX.normalScale;
    }
    for (let slot = 0; slot < SKIN_VERTEX.influences; slot++) {
      mesh.joints[vertex * SKIN_VERTEX.influences + slot] = vertices[start + SKIN_VERTEX.joints + slot]!;
      mesh.weights[vertex * SKIN_VERTEX.influences + slot] = vertices[start + SKIN_VERTEX.weights + slot]!;
    }
    if (vertex % everyVertices === everyVertices - 1) yield;
  }
  return mesh;
}

export function heaviestBone({ joints, weights }: SkinnedMesh, vertex: number): number {
  const first = vertex * SKIN_VERTEX.influences;
  let heaviest = first;
  for (let slot = first + 1; slot < first + SKIN_VERTEX.influences; slot++) if (weights[slot]! > weights[heaviest]!) heaviest = slot;
  return joints[heaviest]!;
}

export function carriageOf({ joints, weights }: SkinnedMesh, vertex: number, bones: readonly DualQuaternion[]): DualQuaternion {
  const first = vertex * SKIN_VERTEX.influences;
  const parts: DualQuaternion[] = [];
  const shares: number[] = [];
  for (let slot = first; slot < first + SKIN_VERTEX.influences; slot++) {
    if (weights[slot] === 0) continue;
    parts.push(bones[joints[slot]!]!);
    shares.push(weights[slot]!);
  }
  return blendDualQuaternions(parts, shares);
}
