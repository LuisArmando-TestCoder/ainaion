/** @central How much of the grass of the rift and of its caves is drawn at a distance. LAWN_STAGES goes from near to far: from so many metres on, a tuft has so many blades, and each blade is bent in so many places. `lawnDrawn` gives the points of a tuft and the tufts of a bed, which thin out as the blades that are left grow wider. */
import { lawnBladeCorners, ROOTS_LOOK } from './shaders/roots.wgsl.ts';

export const LAWN_STAGES = [
  { from: 0, blades: ROOTS_LOOK.grass.blades, segments: 3 },
  { from: 2, blades: 8, segments: 2 },
  { from: 10, blades: 4, segments: 2 },
  { from: 24, blades: 2, segments: 2 },
] as const;

export const LAWN_FROM_AFAR = { metres: 60, blades: 3 } as const;
const KEPT = { least: 0.06, more: 1.35 } as const;

export type LawnSegments = (typeof LAWN_STAGES)[number]['segments'];

export interface LawnDrawn {
  readonly segments: LawnSegments;
  readonly corners: number;
  readonly tufts: number;
}

export function lawnDrawn(tufts: number, metres: number, mostBlades = Infinity): LawnDrawn {
  const { blades, segments } = LAWN_STAGES.findLast(({ from }) => metres >= from) ?? LAWN_STAGES[0];
  const kept = Math.min(1, (ROOTS_LOOK.grass.whole / Math.max(metres, 0.1) + KEPT.least) * KEPT.more);
  return { segments, corners: Math.min(blades, mostBlades) * lawnBladeCorners(segments), tufts: Math.ceil(tufts * kept) };
}
