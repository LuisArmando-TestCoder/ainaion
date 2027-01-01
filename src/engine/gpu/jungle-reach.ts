/** @central How far each plant of the jungle reaches from where it stands, read from its grown body and its own row: how it bends to the ground and gives way to the wind. The jungle is judged by these balls, so a crown that grows wider can never vanish while part of it still shows. How far a giant is, is how far its stem is, in its own metres; the shader measures it the same way, so its relief has sunk when the next body takes over. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { UprightBall } from '../mesh/measured.ts';
import { JUNGLE_ROW_FLOATS, type JungleRun } from '../mesh/roots/jungle-sown.ts';
import { JUNGLE_LOOK } from './shaders/jungle.wgsl.ts';

const ROW = { size: 4, uneven: 10, tall: 11 } as const;
const GIVES = 1.1;

export interface PlantReach {
  readonly middle: Vec3;
  readonly reach: number;
}

export function plantReach(rows: Float32Array, index: number, { height, reach }: UprightBall): PlantReach {
  const row = rows.subarray(index * JUNGLE_ROW_FLOATS, (index + 1) * JUNGLE_ROW_FLOATS);
  const size = row[ROW.size]!;
  return { middle: [row[0]!, row[1]! + height * size, row[2]!], reach: reach * size * GIVES + row[ROW.uneven]! + JUNGLE_LOOK.stirs };
}

export function metresToGiant(rows: Float32Array, index: number, eye: Vec3): number {
  const row = rows.subarray(index * JUNGLE_ROW_FLOATS, (index + 1) * JUNGLE_ROW_FLOATS);
  const [x, foot, z] = [row[0]!, row[1]!, row[2]!];
  return distanceBetween([x, Math.max(foot, Math.min(foot + row[ROW.tall]!, eye[1])), z], eye) / row[ROW.size]!;
}

export function runReach(rows: Float32Array, { centre: [x, y, z], first, count }: JungleRun, ball: UprightBall): number {
  let most = 0;
  for (let index = first; index < first + count; index++) {
    const { middle, reach } = plantReach(rows, index, ball);
    most = Math.max(most, Math.hypot(middle[0] - x, middle[1] - y, middle[2] - z) + reach);
  }
  return most;
}
