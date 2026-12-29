/** @central Asks the stone of the rift for its density over a lattice, cube after cube, and never for more than the skin needs. Where the router says that the land is only a height, one height serves a whole column. Elsewhere the stone is asked coarsely first and finely only near its skin, and what a cube shares with its neighbours is asked once. A block is taken for solid rock or for open air without a closer look when it and every block around it lie at least `DEEP` metres on the same side. */
import type { Box } from '../../world/density/density.ts';
import { plainAt } from '../../world/roots/gorge.ts';
import type { RootShape } from '../../world/roots/root-shape.ts';

export const STONE_LATTICE = { cells: 15, coarse: 3, looksNear: 2 } as const;

const DEEP = 5;
const REACH_OF_BLOCK = 2 * Math.sqrt(3);
const FARTHEST_REACH = 6.5;
const LAPS = 2;
const SIZE = STONE_LATTICE.cells + LAPS;

export interface StoneCube {
  readonly from: readonly [x: number, y: number, z: number];
  readonly values: Float32Array;
  readonly size: number;
}

export type Slabs = readonly [from: number, until: number];
const EVERY_SLAB: Slabs = [0, Infinity];

export const slabsIn = ({ min, max }: Box, voxel: number): number => Math.ceil((max[2] - min[2]) / (STONE_LATTICE.cells * voxel));

export const isMixed = ({ values }: Pick<StoneCube, 'values'>): boolean => {
  const isSolid = values[0]! > 0;
  return !values.every((value) => value > 0 === isSolid);
};

export function* stoneCubes({ stone, techniqueIn }: Pick<RootShape, 'stone' | 'techniqueIn'>, { min, max }: Box, voxel: number, [fromSlab, untilSlab]: Slabs = EVERY_SLAB): Generator<StoneCube | undefined, void> {
  const { cells, coarse, looksNear } = STONE_LATTICE;
  const cube = cells * voxel;
  const [across, tall, long] = [0, 1, 2].map((axis) => Math.ceil((max[axis]! - min[axis]!) / cube) * cells + LAPS) as [number, number, number];
  const blocks = [across, tall, long].map((steps) => Math.ceil(steps / coarse) + 2) as [number, number, number];
  const layer = across * tall;
  const asked = new Float32Array(layer * SIZE).fill(NaN);
  const values = new Float32Array(SIZE ** 3);
  const near = coarse * voxel * looksNear;
  const roughs = new Float64Array(blocks[0] * blocks[1] * blocks[2]).fill(NaN);
  const isFineEnough = REACH_OF_BLOCK * voxel < FARTHEST_REACH;

  const roughIn = (i: number, j: number, k: number): number => {
    const block = i + 1 + (j + 1 + (k + 1) * blocks[1]) * blocks[0];
    const known = roughs[block]!;
    if (!Number.isNaN(known)) return known;
    const fresh = stone(min[0] + (i * coarse + 1) * voxel, min[1] + (j * coarse + 1) * voxel, min[2] + (k * coarse + 1) * voxel);
    roughs[block] = fresh;
    return fresh;
  };

  const isDeepAround = (i: number, j: number, k: number, side: number): boolean => {
    for (let c = k - 1; c <= k + 1; c++) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (roughIn(a, b, c) * side < DEEP) return false;
    return true;
  };

  const fromHeights = (x: number, y: number, z: number): void => {
    for (let c = 0; c < SIZE; c++) for (let a = 0; a < SIZE; a++) {
      const height = plainAt(x + a * voxel, z + c * voxel);
      for (let b = 0; b < SIZE; b++) values[a + (b + c * SIZE) * SIZE] = height - (y + b * voxel);
    }
  };

  const fromStone = (x: number, y: number, z: number, corner: number, first: readonly [number, number, number]): void => {
    for (let k = 0; k < SIZE; k += coarse) for (let j = 0; j < SIZE; j += coarse) for (let i = 0; i < SIZE; i += coarse) {
      const block = [first[0] + i / coarse, first[1] + j / coarse, first[2] + k / coarse] as const;
      const rough = roughIn(...block);
      const isNear = Math.abs(rough) < near && !(isFineEnough && Math.abs(rough) >= DEEP && isDeepAround(...block, Math.sign(rough)));
      for (let c = k; c < Math.min(SIZE, k + coarse); c++) for (let b = j; b < Math.min(SIZE, j + coarse); b++) for (let a = i; a < Math.min(SIZE, i + coarse); a++) {
        const own = a + (b + c * SIZE) * SIZE;
        if (!isNear) {
          values[own] = rough;
          continue;
        }
        const shared = corner + a + b * across + c * layer;
        if (Number.isNaN(asked[shared]!)) asked[shared] = stone(x + a * voxel, y + b * voxel, z + c * voxel);
        values[own] = asked[shared]!;
      }
    }
  };

  const reach = (SIZE - 1) * voxel;
  const step = cells / coarse;
  for (let z = min[2] + fromSlab * cube, away = fromSlab; z < max[2] && away < untilSlab; z += cube, away++) {
    for (let y = min[1], up = 0; y < max[1]; y += cube, up++) {
      for (let x = min[0], over = 0; x < max[0]; x += cube, over++) {
        if (techniqueIn({ min: [x, y, z], max: [x + reach, y + reach, z + reach] }) === 'height') fromHeights(x, y, z);
        else fromStone(x, y, z, (over + up * across) * cells, [over * step, up * step, away * step]);
        yield { from: [x, y, z], values, size: SIZE };
      }
      yield undefined;
    }
    asked.copyWithin(0, cells * layer);
    asked.fill(NaN, LAPS * layer);
  }
}
