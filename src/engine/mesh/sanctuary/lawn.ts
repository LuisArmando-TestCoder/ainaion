/** @central The grass in the beds of a sanctuary: its floor cut into sods (mesh/strewn/sods.ts) wherever its paving leaves a bed (world/sanctuary-paving.ts), a few rows of squares each chore. Bushes, ferns and flowers (beds.ts) stand among it. */
import type { Vec3 } from '../../math/vec3.ts';
import { bedLiesAt, pavingOf } from '../../world/sanctuary-paving.ts';
import { floorAt, rampartOf, type SanctuaryPlan } from '../../world/sanctuary-plan.ts';
import { laySods, type LaidSods, type Sod, SODS, sodsOver, type Triangle } from '../strewn/sods.ts';
import type { Chore } from './stone.ts';

export const BED_LAWN = { rowsEachChore: 4, tall: 1 } as const;

const GROWN = { tall: BED_LAWN.tall, grows: 1, light: 1 } as const;

const oblong = (reach: number, from: number, to: number, height: number): readonly Triangle[] => {
  const [a, b, c, d]: readonly Vec3[] = [[-reach, height, from], [reach, height, from], [reach, height, to], [-reach, height, to]];
  return [[a!, b!, c!], [a!, c!, d!]];
};

export interface LawnWork {
  readonly chores: readonly Chore[];
  readonly laid: () => LaidSods;
}

export function lawnWork(plan: SanctuaryPlan, paving = pavingOf(plan)): LawnWork {
  const pavers = paving.flat();
  const reach = rampartOf(plan).radius;
  const deep = BED_LAWN.rowsEachChore * SODS.metres;
  const levels = [...new Set([0, reach].map((radius) => floorAt(plan, radius)))];
  const sods: Sod[] = [];
  const sow = (height: number, from: number): void => {
    const growthAt = ([x, , z]: Vec3): typeof GROWN | undefined => {
      const radius = Math.hypot(x, z);
      return radius < reach && floorAt(plan, radius) === height && bedLiesAt(plan, pavers, radius, Math.atan2(z, x)) ? GROWN : undefined;
    };
    for (const triangle of oblong(reach, from, from + deep, height)) sods.push(...sodsOver(triangle, growthAt));
  };
  const first = -Math.ceil(reach / deep);
  return {
    chores: levels.flatMap((height) => Array.from({ length: -2 * first }, (_, index) => () => sow(height, (first + index) * deep))),
    laid: () => laySods(sods, 0),
  };
}

export function lawnOf(plan: SanctuaryPlan): LaidSods {
  const work = lawnWork(plan);
  work.chores.forEach((chore) => chore());
  return work.laid();
}
