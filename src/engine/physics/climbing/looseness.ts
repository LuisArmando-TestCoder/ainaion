/** @central How loose a body hangs, one number from 0, muscles hold every limb where it belongs, to 1, the feet are off and only the hands still hold. A surface that is thrown about shakes it loose, less whoever holds still and braces; a hold that is caught at speed does too, and one that is caught in the middle of a crash does wholly. It firms up again only as its own swinging dies down. What the body does meanwhile is not told here but worked out by `physics/hung-body.ts`. */
import { smoothstep } from '../../math/smoothstep.ts';
import { length, type Vec3 } from '../../math/vec3.ts';
import { CLIMBING } from './plan.ts';

export interface Shaken {
  readonly gravity: number;
  readonly quickening: Vec3;
  readonly braces: boolean;
  readonly upright: number;
  readonly swings: number;
}

const { loose: LOOSE } = CLIMBING;

const violenceOf = (quickening: Vec3, gravity: number): number => smoothstep(LOOSE.throwsOff[0], LOOSE.throwsOff[1], length(quickening) / gravity);

export const caughtLoose = (metresPerSecond: number): number => LOOSE.catches.loosest * smoothstep(LOOSE.catches.from, LOOSE.catches.full, metresPerSecond);

export function stepLoose(before: number, { gravity, quickening, braces, upright, swings }: Shaken, seconds: number): number {
  const wanted = violenceOf(quickening, gravity) * (braces ? LOOSE.braced : 1) * (1 - upright);
  const isCalm = 1 - smoothstep(LOOSE.calms[0], LOOSE.calms[1], swings);
  const pace = wanted > before ? LOOSE.letsGo : LOOSE.takesUp * Math.max(LOOSE.leastTakesUp, isCalm);
  return before + (wanted - before) * (1 - Math.exp(-pace * seconds));
}

export const controlAt = (loose: number): number => 1 - (1 - LOOSE.control.least) * smoothstep(0, LOOSE.control.from, loose);

export const hangsAt = (loose: number, isHanging: boolean): boolean => loose > (isHanging ? LOOSE.hangs.until : LOOSE.hangs.from);
