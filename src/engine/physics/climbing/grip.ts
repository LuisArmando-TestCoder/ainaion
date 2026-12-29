/** @central The strength of the grip. What tires the hands is the push they must take up: weight, and whatever the skin under them does when it swings, halts or shakes. What the skin itself carries, by standing under the feet, costs nothing, so a gentle back is a place to rest and an overhang is the hardest of all, with no list of resting places anywhere. */
import { add, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { CLIMBING } from './plan.ts';

export interface Felt {
  readonly up: Vec3;
  readonly normal: Vec3;
  readonly gravity: number;
  readonly quickening: Vec3;
}

export interface Straining {
  readonly isMoving: boolean;
  readonly isFast: boolean;
  readonly isShaking: boolean;
}

const { grip: GRIP } = CLIMBING;

export function pullOnHands({ up, normal, gravity, quickening }: Felt): number {
  const hardest = Math.min(1, GRIP.mostPush / Math.max(GRIP.mostPush, length(quickening)));
  const push = add(scale(up, gravity), scale(quickening, hardest));
  const pressed = dot(push, normal);
  const along = length(sub(push, scale(normal, pressed)));
  return (Math.max(0, along - GRIP.friction * Math.max(0, pressed)) + Math.max(0, -pressed)) / gravity;
}

export function gripAfter(grip: number, pull: number, { isMoving, isFast, isShaking }: Straining, seconds: number): number {
  if (!isShaking && pull < GRIP.restsBelow) return Math.min(1, grip + seconds / GRIP.recovers);
  const works = isMoving ? (isFast ? GRIP.fast : GRIP.moving) : 1;
  const strain = isShaking ? (pull + GRIP.shaken) * GRIP.shaking : pull * works;
  return Math.max(0, grip - (strain * seconds) / GRIP.hangs);
}

export const gripRested = (grip: number, seconds: number): number => Math.min(1, grip + seconds / GRIP.recovers);

export function gripAfterJolt(grip: number, speed: number): number {
  const { from, full } = GRIP.jolt;
  return Math.max(GRIP.catches, grip - Math.max(0, speed - from) / (full - from));
}
