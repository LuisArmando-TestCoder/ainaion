/** @central How high a spot of ground stands over the running or still water beside it, as one share that fits a byte of a mesh corner: water falls as it runs, so every corner keeps its own height and the paint reads it there. 0 is dry ground out of reach of any water, and 1 lies deep in a bed. It takes any waters that can tell their level and how far their bank is. */
import type { Vec3 } from '../math/vec3.ts';
import { f } from '../math/wgsl-values.ts';

export interface OverWaterRules {
  readonly dryFrom: number;
  readonly span: number;
  readonly under: number;
  readonly beside: number;
  readonly dries: number;
}

export type WaterBeside = (x: number, z: number) => { readonly level: number; readonly toBank: number } | undefined;

export const wetShareBy = ({ dryFrom, span, under, beside, dries }: OverWaterRules, waters: readonly WaterBeside[]) => ([x, y, z]: Vec3): number => {
  const heights = waters.flatMap((waterAt): number[] => {
    const water = waterAt(x, z);
    if (!water || y < water.level - under) return [];
    return [y - water.level + Math.max(0, water.toBank - beside) * dries];
  });
  return Math.max(0, Math.min(1, (dryFrom - Math.min(dryFrom, ...heights)) / span));
};

export const overWaterWgsl = ({ dryFrom, span }: OverWaterRules): string => `
fn overWaterOf(wet: f32) -> f32 {
  return ${f(dryFrom)} - ${f(span)} * wet + 40.0 * (1.0 - smoothstep(0.0, 0.1, wet));
}
`;
