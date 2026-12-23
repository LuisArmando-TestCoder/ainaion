/** @central A wall of stone blocks with a doorway, for testing how the being, the camera and the voxels meet walls. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../src/engine/math/vec3.ts';

export const RUINS = {
  buried: 1.5,
} as const;

export interface Block {
  readonly min: Vec3;
  readonly max: Vec3;
}

export interface Ruin {
  readonly origin: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly blocks: readonly Block[];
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
  return { origin: ground, right: cross(up, forward), up, forward, blocks: RUIN_BLOCKS };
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
