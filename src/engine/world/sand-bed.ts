import { normalize, type Vec3 } from '../math/vec3.ts';
import { SAND, SAND_CELLS_PER_UNIT } from './sand-params.ts';

export interface SandCell {
  readonly face: number;
  readonly x: number;
  readonly y: number;
}

function majorAxis(direction: Vec3): number {
  const [x, y, z] = direction.map(Math.abs) as [number, number, number];
  if (x >= y && x >= z) return 0;
  return y >= z ? 1 : 2;
}

export function sandCellOf(direction: Vec3): SandCell {
  const axis = majorAxis(direction);
  const major = direction[axis]!;
  const across = (offset: number): number => (direction[(axis + offset) % 3]! / Math.abs(major) + 1) * SAND_CELLS_PER_UNIT;
  return { face: axis * 2 + (major < 0 ? 1 : 0), x: across(1), y: across(2) };
}

export function sandCellOn(face: number, direction: Vec3): SandCell | null {
  const axis = Math.floor(face / 2);
  const toward = direction[axis]! * (face % 2 === 1 ? -1 : 1);
  if (toward <= SAND.faceReach) return null;
  const across = (offset: number): number => (direction[(axis + offset) % 3]! / toward + 1) * SAND_CELLS_PER_UNIT;
  return { face, x: across(1), y: across(2) };
}

export function sandDirection(cell: SandCell): Vec3 {
  const axis = Math.floor(cell.face / 2);
  const direction: [number, number, number] = [0, 0, 0];
  direction[axis] = cell.face % 2 === 1 ? -1 : 1;
  direction[(axis + 1) % 3] = cell.x / SAND_CELLS_PER_UNIT - 1;
  direction[(axis + 2) % 3] = cell.y / SAND_CELLS_PER_UNIT - 1;
  return normalize(direction);
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function slump(heights: Float32Array, size: number, reposeDrop: number, rate: number): Float32Array {
  const at = (x: number, y: number): number => heights[((y + size) % size) * size + ((x + size) % size)]!;
  return heights.map((height, index) => {
    const x = index % size;
    const y = Math.floor(index / size);
    const moved = NEIGHBOURS.reduce((sum, [dx, dy]) => {
      const difference = at(x + dx, y + dy) - height;
      return sum + Math.sign(difference) * Math.max(Math.abs(difference) - reposeDrop, 0);
    }, 0);
    return height + rate * moved;
  });
}
