/** @central In which order the models of the rocks are needed by somebody who stands at `from`: the one that stands nearest first. */
import { distanceBetween, normalize, type Vec3 } from '../../engine/math/index.ts';
import type { Rocks } from '../../engine/world/index.ts';

export function nearestFirst({ all, models }: Pick<Rocks, 'all' | 'models'>, from: Vec3): readonly number[] {
  const way = normalize(from);
  const metres = models.map(() => Infinity);
  for (const { model, up } of all) metres[model] = Math.min(metres[model]!, distanceBetween(up, way));
  return models.map((_, model) => model).sort((one, other) => metres[one]! - metres[other]!);
}
