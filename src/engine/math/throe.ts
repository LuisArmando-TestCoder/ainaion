/** @central One throe: a great being shakes itself to be rid of what clings to it. It rises, rolls to and fro and dies away, as a pure function of time, so the picture, the skin and the hands that hold on all agree without telling one another. */
import { smoothstep } from './smoothstep.ts';

export interface Temper {
  readonly lasts: number;
  readonly turns: number;
  readonly every: number;
}

export interface Throe extends Temper {
  readonly begins: number;
}

const SWELLS = 0.25;
const FADES = 0.4;

export function rollOf(throe: Throe | null | undefined, seconds: number): number {
  if (!throe) return 0;
  const share = (seconds - throe.begins) / throe.lasts;
  if (share <= 0 || share >= 1) return 0;
  return throe.turns * smoothstep(0, SWELLS, share) * (1 - smoothstep(1 - FADES, 1, share)) * Math.sin((2 * Math.PI * (seconds - throe.begins)) / throe.every);
}
