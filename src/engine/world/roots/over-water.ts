/** @central How high a spot of the rock under the earth stands over the running water beside it, as one share that fits a byte: the brooks fall as they run, so every corner of the rock keeps its own height and the paint of the caves reads it there. 0 is dry rock out of reach of any water, and 1 lies deep in a bed. */
import { CAVE_RIVER, RIFT_RIVER } from './cave-rivers.ts';
import type { Spot } from './root-plan.ts';

export const OVER_WATER = { dryFrom: 2, span: 3, under: 3, beside: 3, dries: 0.15 } as const;

const O = OVER_WATER;

export function wetShareAt([x, y, z]: Spot): number {
  const heights = [CAVE_RIVER, RIFT_RIVER].flatMap((course): number[] => {
    const water = course.waterAt(x, z);
    if (!water || y < water.level - O.under) return [];
    return [y - water.level + Math.max(0, water.toBank - O.beside) * O.dries];
  });
  return Math.max(0, Math.min(1, (O.dryFrom - Math.min(O.dryFrom, ...heights)) / O.span));
}
