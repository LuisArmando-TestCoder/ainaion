/** @central Joins stones made by hand to the skin of the roots, so they are drawn, lit and stood upon like the rest of the stone. */
import type { RootSolid } from './root-mesh.ts';

const together = (one: Float32Array, other: Float32Array): Float32Array => {
  const both = new Float32Array(one.length + other.length);
  both.set(one);
  both.set(other, one.length);
  return both;
};

export function withStones(solid: RootSolid, stones: readonly RootSolid[]): RootSolid {
  return stones.reduce((whole, block) => {
    const first = whole.corners.length / 3;
    const triangles = new Uint32Array(whole.triangles.length + block.triangles.length);
    triangles.set(whole.triangles);
    triangles.set(block.triangles.map((corner) => corner + first), whole.triangles.length);
    return { corners: together(whole.corners, block.corners), normals: together(whole.normals, block.normals), triangles, ...(whole.parts && { parts: [...whole.parts, { first, rank: 0 }] }) };
  }, solid);
}
