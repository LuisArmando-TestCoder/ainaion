/** @central The two meshes every flower is drawn from: a full one near the walker, with curved petals in layers, a round heart and leaves on its stem, and a light one far away. A vertex says only which part it belongs to, how far along that part and how far aside; flower-shape.wgsl.ts and flower.wgsl.ts give it the shape of its kind, and flower-body.wgsl.ts its leaves. */
import type { SolidMesh } from './solid-mesh.ts';

export const FLOWER_VERTEX_FLOATS = 4;
export const FLOWER_PART = { petal: 0, stem: -1, heart: -2, leaf: -4 } as const;
export const FLOWER_LEAVES = 3;

export interface FlowerDetail {
  readonly petals: number;
  readonly isCut?: boolean;
  readonly petalRows: readonly number[];
  readonly petalColumns: readonly number[];
  readonly stemRows: readonly number[];
  readonly heartRows: readonly number[];
  readonly heartSides: number;
  readonly leafRows: readonly number[];
}

type Row = readonly number[];

function sheet(vertices: number[], indices: number[], part: number, rows: readonly (readonly [along: number, asides: Row])[]): void {
  let below: Row = [];
  for (const [along, asides] of rows) {
    const above = asides.map((aside) => vertices.push(part, along, aside, 0) / FLOWER_VERTEX_FLOATS - 1);
    indices.push(...bridge(below, above));
    below = above;
  }
}

function bridge(below: Row, above: Row): number[] {
  if (below.length === 0) return [];
  if (below.length === 1) return above.slice(1).flatMap((right, column) => [below[0]!, above[column]!, right]);
  if (above.length === 1) return below.slice(1).flatMap((right, column) => [below[column]!, above[0]!, right]);
  return below.slice(1).flatMap((right, column) => [below[column]!, above[column]!, right, above[column]!, above[column + 1]!, right]);
}

export function flowerMesh({ petals, isCut = false, petalRows, petalColumns, stemRows, heartRows, heartSides, leafRows }: FlowerDetail): SolidMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  const petal = (row: number): Row => (row === 0 || (row === 1 && !isCut) ? [0] : petalColumns);
  const pinched = (row: number): Row => (row === 0 || row === 1 ? [0] : petalColumns);
  const around = Array.from({ length: heartSides + 1 }, (_, side) => side / heartSides);
  sheet(vertices, indices, FLOWER_PART.stem, stemRows.map((row) => [row, [-1, 1]]));
  for (let which = 0; which < petals; which += 1) sheet(vertices, indices, which, petalRows.map((row) => [row, petal(row)]));
  sheet(vertices, indices, FLOWER_PART.heart, heartRows.map((row) => [row, row === 1 ? [0] : around]));
  if (leafRows.length > 0) for (let leaf = 0; leaf < FLOWER_LEAVES; leaf += 1) sheet(vertices, indices, FLOWER_PART.leaf - leaf, leafRows.map((row) => [row, pinched(row)]));
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}
