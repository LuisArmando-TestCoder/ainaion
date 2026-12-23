/** @central A round of triangles as even as can be: an icosahedron, each side split in four as often as asked. Rocks take their own shapes from it in the shader. */
import { add, normalize, type Vec3 } from '../math/index.ts';

const GOLDEN = (1 + Math.sqrt(5)) / 2;
const CORNERS: readonly Vec3[] = ([[-1, GOLDEN, 0], [1, GOLDEN, 0], [-1, -GOLDEN, 0], [1, -GOLDEN, 0], [0, -1, GOLDEN], [0, 1, GOLDEN], [0, -1, -GOLDEN], [0, 1, -GOLDEN], [GOLDEN, 0, -1], [GOLDEN, 0, 1], [-GOLDEN, 0, -1], [-GOLDEN, 0, 1]] as const).map((corner) => normalize(corner));
const SIDES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] as const;

type Triangle = readonly [Vec3, Vec3, Vec3];

function split([a, b, c]: Triangle): readonly Triangle[] {
  const [ab, bc, ca] = [normalize(add(a, b)), normalize(add(b, c)), normalize(add(c, a))];
  return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
}

export function rockTriangles(splits: number): Float32Array {
  let triangles: readonly Triangle[] = SIDES.map(([a, b, c]) => [CORNERS[a]!, CORNERS[b]!, CORNERS[c]!]);
  for (let round = 0; round < splits; round++) triangles = triangles.flatMap(split);
  return new Float32Array(triangles.flat(2));
}
