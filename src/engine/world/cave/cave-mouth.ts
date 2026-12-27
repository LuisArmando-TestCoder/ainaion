/** @central The arch the caves begin with. Nothing on the land leads to it: the only way in is the pass at the end of the hall under the stone roots. Both sides are hollowed by the one curve below, so the rock of the caves and the stone of the roots meet in a single ragged rim, and the caves close it with a lip that faces out. */
import { gradientNoise3 } from '../noise.ts';

export const CAVE_MOUTH = {
  closesTo: 1.8,
  arch: { width: 4.3, height: 4.5 },
  half: 1.82,
  shoulder: 1.4,
  ragged: { by: 0.34, metres: 1.5, noise: 419 },
  lipAt: -0.06,
  lipReachesDown: 1.1,
  openUntil: 8,
  cornerMelts: 2.2,
  becomesCave: { from: 0.4, to: 5.5 },
} as const;

export function mouthAir(x: number, y: number, wider = 0): number {
  const { half, shoulder, ragged } = CAVE_MOUTH;
  const out = y > shoulder ? Math.hypot(x, y - shoulder) : Math.abs(x);
  return half + wider + ragged.by * gradientNoise3(x / ragged.metres, y / ragged.metres, 0.5, ragged.noise) - out;
}
