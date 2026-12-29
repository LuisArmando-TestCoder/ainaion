/** @central What it is to be struck by something heavy. Whatever has weight and moves can be told as a `Heavy`, a box with a place, a turn, a velocity and a mass: a boat that falls, a log that rolls, a loose board, or any body of a rigid-body world. `blowOf` finds the hardest meeting of such a box with a body during the last step and says how much speed the body takes from it, by the plain law of a push shared between two masses. `pushedOutOf` keeps a limp body out of the boxes: ahead of them while there is room, and out to the side before they press it into the ground. Nothing here knows who is struck or by what. */
import { CONTACT_RADIUS, JOINTS, type BodyPose } from '../body/anatomy.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { undone } from '../math/quaternion.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Ground } from './walker.ts';

export const HEAVY_THINGS = {
  bodyKilograms: 74,
  feltFrom: 1.6,
  sweeps: 6,
  bodyReaches: 1.4,
  leavesRoom: 0.34,
  facesDown: -0.3,
  facesUp: 0.6,
  squeezesOut: 4,
  raises: 0.6,
  spreads: 0.4,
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
    return { at: sub(point, scale(normal, radius)), way: normal, speed: closing, gives: givenBy(closing, heavy.kilograms) };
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

function wayOut({ at, turn, half }: Heavy, middle: Vec3, ground: Ground): Vec3 {
  const up = normalize(at);
  const local = rotateByQuaternion(undone(turn), sub(middle, at));
  const faces = AXES.flatMap((axis) => [-1, 1].map((sign) => ({ normal: rotateByQuaternion(turn, axisOf(axis, sign)), far: half[axis] - sign * local[axis] })));
  const lowest = length(at) - AXES.reduce<number>((sum, axis) => sum + half[axis] * Math.abs(dot(rotateByQuaternion(turn, axisOf(axis, 1)), up)), 0);
  const hasRoomBelow = lowest - ground.under(up).radius > HEAVY_THINGS.leavesRoom;
  const { facesDown, facesUp } = HEAVY_THINGS;
  const isOnTop = dot(sub(middle, at), up) > 0;
  const open = faces.filter(({ normal }) => (hasRoomBelow || dot(normal, up) > facesDown) && (isOnTop || dot(normal, up) < facesUp));
  return open.reduce((nearest, face) => (face.far < nearest.far ? face : nearest)).normal;
}

export type PushedOut = (point: Vec3, radius: number, before: Vec3, after: number, step: number) => Vec3;

export interface Pushing {
  readonly pushedOut: PushedOut;
  readonly lifts: number;
  readonly shoves: number;
}

export function pushedOutOf(heavies: readonly Heavy[], body: BodyPose, ground: Ground, seconds: number): Pushing | undefined {
  const near = heavies.filter((heavy) => isNear(heavy, body, seconds)).map((heavy) => {
    const way = wayOut(heavy, body.pelvis, ground);
    const upward = Math.max(0, dot(way, normalize(body.pelvis)));
    const presses = Math.max(dot(heavy.velocity, way), HEAVY_THINGS.squeezesOut * (1 - upward), HEAVY_THINGS.raises);
    return { from: sub(heavy.at, scale(heavy.velocity, seconds)), heavy, way, presses };
  });
  if (near.length === 0) return undefined;
  const lifts = Math.max(0, ...near.map(({ way, presses }) => presses * dot(way, normalize(body.pelvis))));
  const pushedOut: PushedOut = (point, radius, before, after, step) => near.reduce((kept, { from, heavy, way, presses }) => {
    const now = { ...heavy, at: add(from, scale(heavy.velocity, after)) };
    if (nearestFace(now, kept).gap >= radius) return kept;
    const local = sub(kept, now.at);
    const reach = AXES.reduce<number>((sum, axis) => sum + heavy.half[axis] * Math.abs(dot(rotateByQuaternion(heavy.turn, axisOf(axis, 1)), way)), 0);
    return add(kept, scale(way, Math.max(0, Math.min(presses * step - dot(sub(kept, before), way), reach + radius - dot(local, way)))));
  }, point);
  return { pushedOut, lifts, shoves: Math.max(...near.map(({ presses }) => presses)) };
}

export function pushedBy({ at, way, speed, gives }: Blow, body: BodyPose, velocity: BodyPose, masses: Readonly<Record<keyof BodyPose, number>>): BodyPose {
  const weights = JOINTS.map((joint) => Math.exp(-((length(sub(body[joint], at)) / HEAVY_THINGS.spreads) ** 2)));
  const [whole, struck] = JOINTS.reduce(([all, near], joint, index) => [all + masses[joint], near + masses[joint] * weights[index]!], [0, 0]);
  const share = (gives * whole) / Math.max(1e-6, struck);
  return Object.fromEntries(JOINTS.map((joint, index) => [joint, add(velocity[joint], scale(way, Math.min(speed, share * weights[index]!)))])) as BodyPose;
}
