/** @central What the hands do while the being moves about: fingers easy at rest, folding loosely as it runs, flat and together as it swims. */
import { blendedShape, HAND_SHAPES, heldLoose, type HandsPose } from '../body/hands.ts';

export const HANDS_IN_MOTION = { foldsFrom: 1.4, foldedAt: 3.4, settlesPerSecond: 7, landsPerSecond: 30 } as const;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export function handsInMotion(speed: number, swim: number): HandsPose {
  const run = clamp01((Math.abs(speed) - HANDS_IN_MOTION.foldsFrom) / (HANDS_IN_MOTION.foldedAt - HANDS_IN_MOTION.foldsFrom));
  const hand = heldLoose(blendedShape(blendedShape(HAND_SHAPES.easy, HAND_SHAPES.running, run), HAND_SHAPES.paddling, clamp01(swim)));
  return { L: hand, R: hand };
}
