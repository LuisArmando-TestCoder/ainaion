/** @central What of a painted tree can be touched, prepared beside the picture with the tree itself: every skin of bark the brush laid, trunk, roots, boughs and the joints between them, under a tree of boxes. Leaves, petals and hanging strands are strokes of paint and stay air. */
import type { Vec3 } from '../../math/vec3.ts';
import { type FeltMesh, feltMesh, skinsIn } from '../../mappings/collision/index.ts';
import { SANCTUARY_VERTEX, type SanctuaryMesh, stuffIn } from './brush.ts';

const FLOAT = 4;
const STUFF_AT = SANCTUARY_VERTEX.stroke + 2;

export function feltBark({ vertices, indices }: Pick<SanctuaryMesh, 'vertices' | 'indices'>): FeltMesh {
  const [bytes, small] = [new Uint8Array(vertices), new Int8Array(vertices)];
  const facing = (corner: number): Vec3 => [0, 1, 2].map((axis) => small[corner * SANCTUARY_VERTEX.bytes + SANCTUARY_VERTEX.normal + axis]!) as unknown as Vec3;
  const metres = new Float32Array(vertices);
  const heartOf = (corner: number): Vec3 => [0, 1, 2].map((axis) => metres[(corner * SANCTUARY_VERTEX.bytes + SANCTUARY_VERTEX.middle) / FLOAT + axis]!) as unknown as Vec3;
  const mesh = { metres, floats: SANCTUARY_VERTEX.bytes / FLOAT, triangles: indices, facing, heartOf };
  return feltMesh(mesh, skinsIn(mesh, (corner) => stuffIn(bytes[corner * SANCTUARY_VERTEX.bytes + STUFF_AT]!) === 'bark'));
}
