/** @central The voxel volume: space cut into cells of VOXEL.cell metres, each classified once as air, ground or boundary from any `Solid`, and kept in bricks of VOXEL.brick cells a side. Other voxel formats (line of sight, textures, meshes) are conversions from these bricks, so each job reads the format that suits it. */
import type { Vec3 } from '../math/vec3.ts';
import type { VoxelCell } from './voxel-walk.ts';

export const VOXEL = {
  cell: 0.5,
  brick: 16,
  bricksKept: 2048,
  fineStep: 0.1,
} as const;

export type Solid = (point: Vec3) => boolean;

export const CELL_KINDS = { unknown: 0, air: 1, ground: 2, boundary: 3 } as const;
export type CellKind = (typeof CELL_KINDS)[keyof typeof CELL_KINDS];

export interface Volume {
  readonly solid: Solid;
  readonly kindOf: (cell: VoxelCell) => CellKind;
  readonly bricks: () => number;
  readonly forget: () => void;
}

const BRICK_CELLS = VOXEL.brick ** 3;
const KEY_SPAN = 4096;
const CORNERS: readonly Vec3[] = [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z): Vec3 => [x, y, z])));
const CENTRE: Vec3 = [0.5, 0.5, 0.5];

const brickOf = (index: number): number => Math.floor(index / VOXEL.brick);
const within = (index: number): number => index - brickOf(index) * VOXEL.brick;
const brickKey = (cell: VoxelCell): number => (brickOf(cell[0]) + KEY_SPAN) + (brickOf(cell[1]) + KEY_SPAN) * 2 * KEY_SPAN + (brickOf(cell[2]) + KEY_SPAN) * 4 * KEY_SPAN * KEY_SPAN;
const slotOf = (cell: VoxelCell): number => within(cell[0]) + within(cell[1]) * VOXEL.brick + within(cell[2]) * VOXEL.brick * VOXEL.brick;

function classified(solid: Solid, cell: VoxelCell): CellKind {
  const at = (share: Vec3): Vec3 => [(cell[0] + share[0]) * VOXEL.cell, (cell[1] + share[1]) * VOXEL.cell, (cell[2] + share[2]) * VOXEL.cell];
  const filled = [CENTRE, ...CORNERS].filter((share) => solid(at(share))).length;
  if (filled === 0) return CELL_KINDS.air;
  return filled === CORNERS.length + 1 ? CELL_KINDS.ground : CELL_KINDS.boundary;
}

export function createVolume(solid: Solid): Volume {
  const bricks = new Map<number, Uint8Array>();
  const brickFor = (cell: VoxelCell): Uint8Array => {
    const key = brickKey(cell);
    const kept = bricks.get(key);
    if (kept) return kept;
    if (bricks.size >= VOXEL.bricksKept) bricks.clear();
    const fresh = new Uint8Array(BRICK_CELLS);
    bricks.set(key, fresh);
    return fresh;
  };
  return {
    solid,
    kindOf: (cell) => {
      const brick = brickFor(cell);
      const slot = slotOf(cell);
      if (brick[slot] === CELL_KINDS.unknown) brick[slot] = classified(solid, cell);
      return brick[slot] as CellKind;
    },
    bricks: () => bricks.size,
    forget: () => bricks.clear(),
  };
}
