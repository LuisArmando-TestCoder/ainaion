/** @central How many corners a form needs to be seen as round. A circle and a wave are the same question: how far flat faces may cut across a bow before the eye can tell. So a trunk, a flute on it and a leaf are all laid as finely as the pixel asks and no finer, and a form that no longer stands asks for none. */
import { STANDS_OUT } from './stands-out.ts';

export const FEWEST = { round: 3, wave: 3.5 } as const;

export function cornersPerBow(height: number, metresPerPixel: number, fewest: number = FEWEST.round): number {
  const allowed = Math.min(1, (STANDS_OUT.strays * metresPerPixel) / height);
  return Math.max(fewest, Math.PI / Math.acos(1 - allowed));
}
