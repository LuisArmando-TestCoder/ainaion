/** @central The strength of the grip, worked out as the statics of a body on a wall. The feet carry what they can and the hands must take up the rest: against tipping off, against sliding down and against whatever the surface does when it swings or halts. So an upright wall costs little, every degree of overhang costs more, a roof costs half the weight, and a gentle slope is a place to rest, with no list of resting places anywhere. A thick coat is easier to hold than bare hide. Hands that hold less than their critical share recover, as the muscles of a forearm do. */
import { add, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { CLIMBING } from './plan.ts';

export interface Felt {
  readonly up: Vec3;
  readonly normal: Vec3;
  readonly gravity: number;
  readonly quickening: Vec3;
  readonly footing: number;
}

export interface Straining {
  readonly isMoving: boolean;
  readonly isFast: boolean;
  readonly isShaking: boolean;
  readonly shakesOut: boolean;
}

const { grip: GRIP, statics: STATICS, shakesOut: SHAKES_OUT } = CLIMBING;

export function loadOnHands({ up, normal, gravity, quickening, footing }: Felt): number {
  const hardest = Math.min(1, STATICS.mostPush / Math.max(STATICS.mostPush, length(quickening)));
  const push = add(up, scale(quickening, hardest / gravity));
  const pressed = dot(push, normal);
  const sliding = Math.max(0, length(sub(push, scale(normal, pressed))) - STATICS.friction * Math.max(0, pressed));
  const tipping = Math.max(0, (sliding * STATICS.off - pressed * STATICS.high) / STATICS.tall);
  const slipping = sliding * (1 - footing);
  return Math.sqrt(tipping ** 2 + slipping ** 2);
}

export const strainOn = (coat: number | null): number => (coat === null ? 1 : GRIP.coat.bare + (GRIP.coat.thick - GRIP.coat.bare) * coat);
export const shareOfStrength = (load: number): number => load / GRIP.strength;
export const isTiring = (load: number): boolean => shareOfStrength(load) > GRIP.critical;

export function gripAfter(grip: number, load: number, { isMoving, isFast, isShaking, shakesOut }: Straining, seconds: number): number {
  const works = isMoving ? (isFast ? GRIP.fast : GRIP.moving) : 1;
  const over = shareOfStrength(load) * works - GRIP.critical;
  const spent = isShaking ? Math.max(0, over) * GRIP.spends + GRIP.shaken * (isMoving ? 1 : GRIP.braced) : over > 0 ? over * GRIP.spends : (over / GRIP.critical / GRIP.recovers) * (shakesOut ? SHAKES_OUT.restores : 1);
  return Math.max(0, Math.min(1, grip - spent * seconds));
}

export const gripRested = (grip: number, seconds: number): number => Math.min(1, grip + seconds / GRIP.recovers);

export function gripAfterJolt(grip: number, speed: number): number {
  const { from, full } = GRIP.jolt;
  return Math.max(GRIP.catches, grip - Math.max(0, speed - from) / (full - from));
}
