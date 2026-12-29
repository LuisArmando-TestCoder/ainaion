/** @central One throe: a great being shakes itself to be rid of what clings to it. First it tenses and leans slowly away, which is the warning; then it rolls to and fro and dies away. It is a pure function of time, so the picture, the skin and the hands that hold on all agree without telling one another. `head` says how much more than the trunk its head is thrown. */
import { smoothstep } from './smoothstep.ts';

export interface Temper {
  readonly tenses: number;
  readonly lasts: number;
  readonly turns: number;
  readonly every: number;
  readonly head: number;
}

export interface Throe extends Temper {
  readonly begins: number;
}

const SWELLS = 0.25;
const FADES = 0.4;
const LEANS_AWAY = 0.4;

export function rollOf(throe: Throe | null | undefined, seconds: number): number {
  if (!throe) return 0;
  const spent = seconds - throe.begins;
  const shaken = spent - throe.tenses;
  const share = shaken / throe.lasts;
  if (spent <= 0 || share >= 1) return 0;
  const swell = smoothstep(0, SWELLS, share);
  const leaning = -LEANS_AWAY * smoothstep(0, throe.tenses, spent) * (1 - swell);
  return throe.turns * (leaning + swell * (1 - smoothstep(1 - FADES, 1, share)) * Math.sin((2 * Math.PI * shaken) / throe.every));
}
