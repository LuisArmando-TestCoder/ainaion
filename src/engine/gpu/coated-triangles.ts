/** @central The part of a giant's skin that down can grow on: of its finest level, only triangles whose coat is not bare all over and that no strand or feather carries whole. Where hide passes into a feather the down grows shorter by the share the feather has in it (giant.wgsl.ts). Everything else would be drawn once for every shell and shown nowhere. */
import { GIANT_THREADS, type GiantAsset } from '../life/giant/rig.ts';
import { SKIN_VERTEX } from '../math/skinned-mesh.ts';
import type { Vec3 } from '../math/vec3.ts';
import { giantCoatAt } from '../world/giant-coat.ts';
import { isThreadedBy } from './bone-threads.ts';

export function coatedTriangles({ vertices, indices, levels, bones }: Pick<GiantAsset, 'vertices' | 'indices' | 'levels' | 'bones'>): Uint32Array<ArrayBuffer> {
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const isThreaded = isThreadedBy(bones, GIANT_THREADS);
  const known = new Map<number, boolean>();
  const isCoated = (vertex: number): boolean => {
    const before = known.get(vertex);
    if (before !== undefined) return before;
    const start = vertex * SKIN_VERTEX.bytes;
    const place = [0, 2, 4].map((offset) => view.getInt16(start + offset, true) / SKIN_VERTEX.placeScale) as unknown as Vec3;
    const isHide = Array.from({ length: SKIN_VERTEX.influences }, (_, slot) => slot).some((slot) => vertices[start + SKIN_VERTEX.weights + slot]! > 0 && !isThreaded[vertices[start + SKIN_VERTEX.joints + slot]!]);
    const coated = isHide && giantCoatAt(place) > 0;
    known.set(vertex, coated);
    return coated;
  };
  const { first, count } = levels[0]!;
  const kept: number[] = [];
  for (let at = first; at < first + count; at += 3) {
    const triangle = [indices[at]!, indices[at + 1]!, indices[at + 2]!];
    if (triangle.some(isCoated)) kept.push(...triangle);
  }
  return new Uint32Array(kept);
}
