/** @central What a body carries into a fall when whatever moved it is suddenly gone, one rule for a board, a glider, a boat's blow or its own feet. `felt` watches how the whole body moves, step by step, and remembers the speed of the step before and how it was being quickened along the ground. `thrownOn` is the motion it goes on with: that speed as a vector, a push along the quickening in proportion to it, and a topple over its feet toward what it lost, as the feet stop with the board and the head does not. */
import { JOINTS, type BodyPose, type Joint } from '../body/anatomy.ts';
import { add, cross, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { MASS } from './ragdoll.ts';

export const CARRIED_ON = { follows: 8, strongest: 14, lasts: 0.28, topples: 0.3, fastestTopple: 6, carriedFrom: 70 } as const;

export interface Inertia {
  readonly before: Vec3;
  readonly velocity: Vec3;
  readonly quickened: Vec3;
}

const STILL: Vec3 = [0, 0, 0];
export const NO_INERTIA: Inertia = { before: STILL, velocity: STILL, quickened: STILL };

const WHOLE = JOINTS.reduce((sum, joint) => sum + MASS[joint], 0);
const atMost = (vector: Vec3, most: number): Vec3 => scale(vector, Math.min(1, most / Math.max(1e-9, length(vector))));
export const middleOfMass = (each: BodyPose): Vec3 => scale(JOINTS.reduce<Vec3>((sum, joint) => add(sum, scale(each[joint], MASS[joint])), STILL), 1 / WHOLE);

export function felt({ velocity: before, quickened }: Inertia, last: BodyPose, shown: BodyPose, seconds: number): Inertia {
  const velocity = scale(sub(middleOfMass(shown), middleOfMass(last)), 1 / seconds);
  if (length(velocity) > CARRIED_ON.carriedFrom) return NO_INERTIA;
  const gained = atMost(tangentPart(scale(sub(velocity, before), 1 / seconds), normalize(shown.pelvis)), CARRIED_ON.strongest);
  return { before, velocity, quickened: mix(quickened, gained, 1 - Math.exp(-CARRIED_ON.follows * seconds)) };
}

export function thrownOn({ before, velocity }: Inertia, { quickened }: Pick<Inertia, 'quickened'>, last: BodyPose, shown: BodyPose, tripped: number, seconds: number): BodyPose {
  const up = normalize(shown.pelvis);
  const goesOn = length(before) > length(velocity) ? before : velocity;
  const pushed = add(goesOn, scale(quickened, CARRIED_ON.lasts));
  const lost = tangentPart(add(sub(pushed, velocity), scale(goesOn, tripped)), up);
  const topples = atMost(scale(cross(up, lost), CARRIED_ON.topples), CARRIED_ON.fastestTopple);
  const middle = middleOfMass(shown);
  const moves = (joint: Joint): Vec3 => add(sub(scale(sub(shown[joint], last[joint]), 1 / seconds), velocity), add(pushed, cross(topples, sub(shown[joint], middle))));
  return Object.fromEntries(JOINTS.map((joint) => [joint, moves(joint)])) as BodyPose;
}
