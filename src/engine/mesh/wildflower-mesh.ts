/** @central The three meshes a little meadow flower is drawn from, one for each stage of WILDFLOWER_STAGES. They only say which part a corner belongs to, and whether every petal is there; wildflower.wgsl.ts gives it the shape of its kind. */
import { FEWEST_PETALS, MOST_PETALS } from '../world/wildflowers.ts';
import { flowerMesh, FLOWER_VERTEX_FLOATS } from './flower-mesh.ts';
import type { SolidMesh } from './solid-mesh.ts';

export const BLOT_PART = -3;

const BLOT: SolidMesh = {
  vertices: new Float32Array([[0, -1], [1, 0], [0, 1], [-1, 0]].flatMap(([aside, along]) => [BLOT_PART, along!, aside!, 0])),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};

export const wholeFlower = ({ vertices, indices }: SolidMesh): SolidMesh => ({ vertices: vertices.map((value, index) => (index % FLOWER_VERTEX_FLOATS === FLOWER_VERTEX_FLOATS - 1 ? 1 : value)), indices });

export const WILDFLOWER_MESHES = {
  bloom: wholeFlower(flowerMesh({ petals: MOST_PETALS, isCut: true, petalRows: [0, 0.3, 0.65, 0.9, 1], petalColumns: [-1, 0, 1], stemRows: [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 0.95, 1], heartRows: [0, 0.55, 1], heartSides: 9, leafRows: [0, 0.12, 0.28, 0.45, 0.62, 0.81, 1] })),
  simple: flowerMesh({ petals: FEWEST_PETALS, petalRows: [0, 0.6, 1], petalColumns: [-1, 1], stemRows: [0, 0.5, 1], heartRows: [0, 1], heartSides: 4, leafRows: [0, 0.45, 1] }),
  blot: BLOT,
} as const;
