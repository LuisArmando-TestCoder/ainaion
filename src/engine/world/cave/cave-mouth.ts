/** @central The arch the caves begin with, carved out of the wall of the rift itself. Nothing on the land leads to it: the only way in is at the end of the great cave under the roots. mouthRock is the one formula of that arch, above zero in rock. The caves run out into it and the wall of the great cave is bent into it, so around the door both are the same surface to the last corner, and nobody can tell where one ends. `bends` is over how many metres before the door the wall is drawn in. */
import { gradientNoise3, smoothMax } from '../noise.ts';

export const CAVE_MOUTH = {
  arch: { width: 4.3, height: 4.5 },
  half: 1.82,
  shoulder: 1.4,
  ragged: { by: 0.34, metres: 1.5, noise: 419 },
  cornerMelts: 2.2,
  becomesCave: { from: 0.4, to: 5.5 },
  bends: { from: -12, to: -1, over: [24, 34], shutAt: 4 },
} as const;

export function mouthAir(x: number, y: number): number {
  const { half, shoulder, ragged } = CAVE_MOUTH;
  const out = y > shoulder ? Math.hypot(x, y - shoulder) : Math.abs(x);
  return half + ragged.by * gradientNoise3(x / ragged.metres, y / ragged.metres, 0.5, ragged.noise) - out;
}

export const mouthRock = (x: number, y: number): number => smoothMax(-mouthAir(x, y), -y, CAVE_MOUTH.cornerMelts);
