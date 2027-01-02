/** @central What it is to be struck by something heavy. Whatever has weight and moves can be told as a `Heavy`, a box with a place, a turn, a velocity and a mass: a boat that falls, a log that rolls, a loose board, or any body of a rigid-body world. `blowOf` finds the hardest meeting of such a box with a standing body during the last step and says how much speed the body takes from it, by the plain law of a push shared between two masses; a box that is met far from its middle turns away, so less of its weight is felt. It only says that somebody is struck. From then on the body is limp and both are rigid bodies, and physics/rigid keeps them apart. Nothing here knows who is struck or by what. */
import { CONTACT_RADIUS, JOINTS, type BodyPose } from '../body/anatomy.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { undone } from '../math/quaternion.ts';
import { add, cross, dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';

export const HEAVY_THINGS = {
  bodyKilograms: 74,
  feltFrom: 1.6,
  sweeps: 6,
  bodyReaches: 1.4,
  trial: { speed: 6, kilograms: 300 },
} as const;

export interface Heavy {
  readonly at: Vec3;
  readonly turn: Quaternion;
  readonly half: Vec3;
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly kilograms: number;
}

export interface Blow {
  readonly at: Vec3;
  readonly way: Vec3;
  readonly speed: number;
  readonly gives: number;
  readonly trips?: number;
}

export type HeavyThings = () => readonly Heavy[];

export function heavyOf({ at, turn, velocity, spin }: Pick<Heavy, 'at' | 'turn' | 'velocity' | 'spin'>, half: Vec3, kilograms: number): Heavy {
  return { at, turn, half, velocity, spin, kilograms };
}

export const solidKilograms = ([a, b, c]: Vec3, perCubicMetre: number): number => 2 * a * 2 * b * 2 * c * perCubicMetre;

interface Face {
  readonly normal: Vec3;
  readonly gap: number;
}

const AXES = [0, 1, 2] as const;
const axisOf = (axis: number, sign: number): Vec3 => [0, 1, 2].map((each) => (each === axis ? sign : 0)) as unknown as Vec3;
const speedAt = ({ at, velocity, spin }: Heavy, point: Vec3): Vec3 => add(velocity, cross(spin, sub(point, at)));

function feltWeight({ at, turn, half, kilograms }: Heavy, point: Vec3, way: Vec3): number {
  const twist = rotateByQuaternion(undone(turn), cross(sub(point, at), way));
  const [a, b, c] = half.map((metres) => metres * metres) as unknown as Vec3;
  const givesWay = (3 * twist[0] ** 2) / (b + c) + (3 * twist[1] ** 2) / (a + c) + (3 * twist[2] ** 2) / (a + b);
  return kilograms / (1 + givesWay);
}

export const givenBy = (closing: number, kilograms: number): number => (closing * kilograms) / (kilograms + HEAVY_THINGS.bodyKilograms);

function nearestFace({ at, turn, half }: Heavy, point: Vec3): Face {
  const local = rotateByQuaternion(undone(turn), sub(point, at));
  const outside = AXES.map((axis) => Math.sign(local[axis]) * Math.max(0, Math.abs(local[axis]) - half[axis])) as unknown as Vec3;
  const gap = length(outside);
  if (gap > 0) return { normal: rotateByQuaternion(turn, scale(outside, 1 / gap)), gap };
  const axis = AXES.reduce((best, each) => (half[each] - Math.abs(local[each]) < half[best] - Math.abs(local[best]) ? each : best));
  return { normal: rotateByQuaternion(turn, axisOf(axis, local[axis] < 0 ? -1 : 1)), gap: Math.abs(local[axis]) - half[axis] };
}

function isNear({ at, half, velocity }: Heavy, body: BodyPose, seconds: number): boolean {
  return length(sub(at, body.pelvis)) < length(half) + HEAVY_THINGS.bodyReaches + length(velocity) * seconds;
}

function metBy(heavy: Heavy, point: Vec3, radius: number, bodyVelocity: Vec3, seconds: number): Blow | null {
  const speed = speedAt(heavy, point);
  const { sweeps } = HEAVY_THINGS;
  for (let sweep = sweeps; sweep >= 0; sweep--) {
    const { normal, gap } = nearestFace(heavy, add(point, scale(speed, (seconds * sweep) / sweeps)));
    if (gap > radius) continue;
    const closing = dot(speed, normal) - Math.max(0, dot(bodyVelocity, normal));
    return { at: sub(point, scale(normal, radius)), way: normal, speed: closing, gives: givenBy(closing, feltWeight(heavy, point, normal)) };
  }
  return null;
}

export function blowOf(body: BodyPose, bodyVelocity: Vec3, heavies: readonly Heavy[], seconds: number): Blow | null {
  const blows = heavies
    .filter((heavy) => isNear(heavy, body, seconds))
    .flatMap((heavy) => JOINTS.map((joint) => metBy(heavy, body[joint], CONTACT_RADIUS[joint], bodyVelocity, seconds)))
    .filter((blow) => blow !== null);
  const hardest = blows.reduce<Blow | null>((most, blow) => (most === null || blow.gives > most.gives ? blow : most), null);
  return hardest && hardest.gives >= HEAVY_THINGS.feltFrom ? hardest : null;
}
