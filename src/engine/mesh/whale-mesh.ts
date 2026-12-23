/** @central The stand-in space whale as triangles. A vertex holds its place in whale lengths, which limb it belongs to, and its normal; a modelled whale only has to supply the same bytes. */
import { SPACE_WHALE_PARTS, WHALE_LIMBS } from '../world/space-whale.ts';
import { loftSurface, SOLID_VERTEX_FLOATS, stitchedRings, type SolidMesh } from './solid-mesh.ts';

export function whaleMesh(): SolidMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const { limb, shape } of SPACE_WHALE_PARTS) {
    const { points, normals } = loftSurface(shape);
    indices.push(...stitchedRings(shape, vertices.length / SOLID_VERTEX_FLOATS));
    points.forEach((point, index) => vertices.push(...point, WHALE_LIMBS.indexOf(limb), ...normals[index]!, 0));
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}
