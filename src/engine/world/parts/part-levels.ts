/** @central How finely a repeated part is made at each distance, and which of its copies are drawn together. A level may miss the true shape by no more than a pixel hides where that level begins, so the eye finds no swap; PART_LEVELS says how wide a pixel is and where each level ends. `clustered` gathers copies that stand near one another, in rows that run on from bay to bay, so one draw call can take many. It knows no building: whoever repeats something hands it places. */
import type { Vec3 } from '../../math/vec3.ts';

export const PART_LEVELS = { until: [16, 60, 130, 320], pixel: 0.0011, finest: 0.004, thins: [1, 0.6, 0.3, 0.15, 0.06], cell: 24 } as const;

export interface PartLevel {
  readonly from: number;
  readonly until: number;
  readonly misses: number;
  readonly keeps: number;
}

export const partLevels: readonly PartLevel[] = PART_LEVELS.thins.map((keeps, index) => {
  const from = index === 0 ? 0 : PART_LEVELS.until[index - 1]!;
  return { from, until: PART_LEVELS.until[index] ?? Infinity, misses: Math.max(PART_LEVELS.finest, from * PART_LEVELS.pixel), keeps };
});

export function clustered(places: readonly Vec3[], cell: number = PART_LEVELS.cell): readonly (readonly Vec3[])[] {
  const cells = new Map<string, Vec3[]>();
  for (const place of places) {
    const key = place.map((value) => Math.floor(value / cell)).join(' ');
    cells.set(key, [...(cells.get(key) ?? []), place]);
  }
  return [...cells.values()];
}
