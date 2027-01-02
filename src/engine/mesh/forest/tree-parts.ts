/** @central The parts a grown tree is made of, measured from its own finished meshes, so that it is passed over only once no part of it touches the edges of a picture (parts-seen.ts). Every face of the far band is measured and every few corners of the near one, whose faces are small; tests/parts-seen.test.ts holds all finer bands to them. A tree so far off that it is a speck is asked at once, as one ball. Every corner counts with all that the wind may do to it there: wood sways as far as it gives, leaves flutter and hanging strands swing. */
import { mostSwayed } from '../../mappings/swaying/index.ts';
import { type Parted, type PartSpot, partsRound } from '../../math/parts-seen.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { TREE_MATTERS, type TreeMatter, TREE_VERTEX, type TreeMesh } from './tree-brush.ts';

export const TREE_PARTS = { metres: 1.5, mostWind: 0.75, flutters: 0.73, swings: 2.4, leafStirs: 0.25, mostSize: 1.2, spare: 0.1, asksEvery: 4 } as const;

const SHORT = 32767;
const CORNERS = [0, 1, 2] as const;
const CELLS = 64;
const LONG_GREENS: readonly TreeMatter[] = ['strand', 'frond'];

const cellOf = (at: Vec3): number => at.reduce((cell, metres) => cell * CELLS + Math.floor(metres / TREE_PARTS.metres) + CELLS / 2, 0);

function fliesBy(matter: TreeMatter, long: number, swing: number): number {
  if (matter === 'wood') return 0;
  const flutters = LONG_GREENS.includes(matter) ? long * TREE_PARTS.flutters : TREE_PARTS.leafStirs;
  return (flutters + TREE_PARTS.swings * swing ** 1.5) * TREE_PARTS.mostWind;
}

type Corner = Omit<PartSpot, 'part'>;

function cornersOf(vertices: ArrayBuffer): (index: number) => Corner {
  const view = new DataView(vertices);
  return (index) => {
    const from = index * TREE_VERTEX.bytes;
    const metresAt = (at: number): number => view.getFloat32(from + at, true);
    const shareAt = (at: number): number => view.getInt16(from + TREE_VERTEX.offset + at, true) / SHORT;
    const [over, above, beside] = [shareAt(0) * TREE_VERTEX.offsetSpan, shareAt(2) * TREE_VERTEX.offsetSpan, shareAt(4) * TREE_VERTEX.offsetSpan];
    const flies = fliesBy(TREE_MATTERS[view.getUint8(from + TREE_VERTEX.traits)]!, Math.hypot(over, above, beside), Math.max(0, shareAt(6)));
    return { at: [metresAt(0) + over, metresAt(4) + above, metresAt(8) + beside], stirs: TREE_PARTS.spare + flies + mostSwayed(metresAt(TREE_VERTEX.gives) * TREE_PARTS.mostSize, TREE_PARTS.mostWind) };
  };
}

function* facesOf({ vertices, indices }: TreeMesh): Generator<PartSpot> {
  const cornerAt = cornersOf(vertices);
  for (let first = 0; first < indices.length; first += CORNERS.length) {
    const corners = CORNERS.map((corner) => cornerAt(indices[first + corner]!));
    const middle = [0, 1, 2].map((axis) => corners.reduce((sum, { at }) => sum + at[axis]!, 0) / CORNERS.length) as unknown as Vec3;
    for (const corner of corners) yield { ...corner, part: cellOf(middle) };
  }
}

function* someCornersOf({ vertices }: TreeMesh): Generator<PartSpot> {
  const cornerAt = cornersOf(vertices);
  for (let index = 0; index < vertices.byteLength / TREE_VERTEX.bytes; index += TREE_PARTS.asksEvery) {
    const corner = cornerAt(index);
    yield { ...corner, part: cellOf(corner.at) };
  }
}

export interface TreeParts {
  readonly branchByBranch: Parted;
  readonly atOnce: Parted;
}

export function treePartsOf({ near, far, speck }: Readonly<Record<'near' | 'far' | 'speck', TreeMesh>>): TreeParts {
  const { whole } = partsRound(function* () {
    for (const mesh of [far, speck]) yield* facesOf(mesh);
  });
  const branchByBranch = partsRound(function* () {
    yield* facesOf(far);
    yield* someCornersOf(near);
  });
  return { branchByBranch, atOnce: { whole, parts: [{ part: 0, ...whole }] } };
}
