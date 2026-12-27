import { add, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { orthogonalTo } from './frames.ts';

export interface TwoBone {
  readonly middle: Vec3;
  readonly end: Vec3;
}

export function solveTwoBone(root: Vec3, goal: Vec3, upper: number, lower: number, pole: Vec3): TwoBone {
  const toGoal = sub(goal, root);
  const along = normalize(toGoal);
  const reach = Math.max(Math.abs(upper - lower) + 1e-4, Math.min(length(toGoal), upper + lower - 1e-4));
  const end = add(root, scale(along, reach));
  const projection = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const offset = Math.sqrt(Math.max(upper * upper - projection * projection, 0));
  const bendToward = normalize(orthogonalTo(pole, along));
  return { middle: add(add(root, scale(along, projection)), scale(bendToward, offset)), end };
}

export function bentToward(root: Vec3, middle: Vec3, end: Vec3): Vec3 {
  return orthogonalTo(sub(middle, root), normalize(sub(end, root)));
}
