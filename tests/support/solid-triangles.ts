/** @central A solid thing as it is drawn, one corner after another, for a check that picks places on its skin. */
import { SOLID_VERTEX_FLOATS, solidMesh } from '../../src/engine/mesh/index.ts';
import type { SolidKind } from '../../src/engine/world/index.ts';

export const SOLID_TRIANGLES = { floats: 6, normalAt: 3 } as const;

export function trianglesOf(kind: SolidKind): Float32Array {
  const { vertices, indices } = solidMesh(kind, 0);
  return Float32Array.from([...indices].flatMap((corner) => {
    const [x, y, z, , ...rest] = vertices.subarray(corner * SOLID_VERTEX_FLOATS, (corner + 1) * SOLID_VERTEX_FLOATS);
    return [x!, y!, z!, ...rest.slice(0, 3)];
  }));
}
