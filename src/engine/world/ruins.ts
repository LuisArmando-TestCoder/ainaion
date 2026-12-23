/** @central The ruin: stone blocks set in the ground near home, described once in the ruin's own frame (x along the wall, y up, z toward the viewer). Everything that meets the ruin reads these blocks: the walkable ground, the voxel volume for line of sight, and the mesh that draws it. */
import { add, anyPerpendicular, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export const RUINS = {
  cell: 0.5,
  buried: 1.5,
  metresFromHome: 16,
  bearingFromHome: 2.2,
} as const;

export interface Block {
  readonly min: Vec3;
  readonly max: Vec3;
}

export const STONE_LOOKS = ['weathered', 'banded'] as const;
export type StoneLook = (typeof STONE_LOOKS)[number];

export interface Ruin {
  readonly origin: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly blocks: readonly Block[];
  readonly look: StoneLook;
}

const standing = (fromX: number, toX: number, top: number, depth = 1): Block => ({ min: [fromX, -RUINS.buried, 0], max: [toX, top, depth] });
const resting = (fromX: number, toX: number, bottom: number, top: number): Block => ({ min: [fromX, bottom, 0], max: [toX, top, 1] });

export const RUIN_BLOCKS: readonly Block[] = [
  standing(-8, -7, 0.5, 2),
  standing(-7, -6, 1, 2),
  standing(-6, -5, 1.5, 2),
  standing(-5, -3, 2, 2),
  standing(-2, 1, 1),
  standing(2, 3, 3),
  standing(5, 6, 3),
  resting(2, 6, 3, 4),
  standing(7, 9, 3.5),
  standing(9, 10, 2),
];

export function ruinOn(ground: Vec3, toward: Vec3): Ruin {
  const up = normalize(ground);
  const forward = normalize(tangentPart(sub(toward, ground), up));
  return { origin: ground, right: cross(up, forward), up, forward, blocks: RUIN_BLOCKS, look: 'weathered' };
}

export function ruinNear(home: Vec3, radiusUnder: (direction: Vec3) => number): Ruin {
  const from = normalize(home);
  const bearing = rotateAround(normalize(anyPerpendicular(from)), from, RUINS.bearingFromHome);
  const site = normalize(rotateAround(from, bearing, RUINS.metresFromHome / radiusUnder(from)));
  return ruinOn(scale(site, radiusUnder(site)), scale(from, radiusUnder(from)));
}

export function inRuinFrame(ruin: Ruin, world: Vec3): Vec3 {
  const offset = sub(world, ruin.origin);
  return [dot(offset, ruin.right), dot(offset, ruin.up), dot(offset, ruin.forward)];
}

export function fromRuinFrame(ruin: Ruin, local: Vec3): Vec3 {
  return add(ruin.origin, add(scale(ruin.right, local[0]), add(scale(ruin.up, local[1]), scale(ruin.forward, local[2]))));
}

const holds = (block: Block, local: Vec3): boolean => [0, 1, 2].every((axis) => local[axis]! >= block.min[axis]! && local[axis]! < block.max[axis]!);
const over = (block: Block, local: Vec3): boolean => local[0] >= block.min[0] && local[0] < block.max[0] && local[2] >= block.min[2] && local[2] < block.max[2];

export function stoneAt(blocks: readonly Block[], local: Vec3): boolean {
  return blocks.some((block) => holds(block, local));
}

export function inRuin(ruin: Ruin, world: Vec3): boolean {
  return stoneAt(ruin.blocks, inRuinFrame(ruin, world));
}

export function ruinTopUnder(ruin: Ruin, direction: Vec3, groundRadius: number): number {
  const local = inRuinFrame(ruin, scale(direction, groundRadius));
  const rooted = ruin.blocks.filter((block) => block.min[1] <= local[1] && over(block, local));
  if (rooted.length === 0) return groundRadius;
  const top = Math.max(...rooted.map((block) => block.max[1]));
  return Math.max(groundRadius, length(fromRuinFrame(ruin, [local[0], top, local[2]])));
}

export function withRuins(solid: (point: Vec3) => boolean, ruins: readonly Ruin[]): (point: Vec3) => boolean {
  return (point) => solid(point) || ruins.some((ruin) => inRuin(ruin, point));
}

export function highestUnder(ruins: readonly Ruin[], direction: Vec3, groundRadius: number): number {
  return ruins.reduce((radius, ruin) => Math.max(radius, ruinTopUnder(ruin, direction, groundRadius)), groundRadius);
}

export interface CellBounds {
  readonly min: readonly [number, number, number];
  readonly size: readonly [number, number, number];
}

export function ruinCells(blocks: readonly Block[]): CellBounds {
  const lowest = [0, 1, 2].map((axis) => Math.floor(Math.min(...blocks.map((block) => block.min[axis]!)) / RUINS.cell));
  const highest = [0, 1, 2].map((axis) => Math.ceil(Math.max(...blocks.map((block) => block.max[axis]!)) / RUINS.cell));
  return { min: [lowest[0]!, lowest[1]!, lowest[2]!], size: [highest[0]! - lowest[0]!, highest[1]! - lowest[1]!, highest[2]! - lowest[2]!] };
}

export function stoneInCell(blocks: readonly Block[], x: number, y: number, z: number): boolean {
  return stoneAt(blocks, [(x + 0.5) * RUINS.cell, (y + 0.5) * RUINS.cell, (z + 0.5) * RUINS.cell]);
}
