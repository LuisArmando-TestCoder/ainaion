/** @central One rigid body. As in Jolt there are three ways to be one: `static` never moves, `kinematic` goes where it is led and pushes what is in its way, and `dynamic` has weight and is moved by what happens to it. A `BodyPlan` says what a body is, in its own frame; inside the core it is carried by the middle of its weight. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { NO_TURN, spunBy, undone } from '../../math/quaternion.ts';
import { add, cross, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Land, Met } from './land.ts';
import { type Feeler, farthestIn, feelersOf, movedPart, type Part, placedPart, weighed } from './shape.ts';
import { applied, inverted, NO_TENSOR, solved, type Tensor, turnedTensor } from './tensor.ts';

export type Motion = 'static' | 'kinematic' | 'dynamic';
export type BodyId = number;

export interface Matter {
  readonly name: string;
  readonly friction: number;
  readonly bounce: number;
}

export interface Drag {
  readonly through: number;
  readonly turning: number;
  readonly touching: number;
}

export interface RigidPose {
  readonly at: Vec3;
  readonly turn: Quaternion;
}

export interface RigidMotion extends RigidPose {
  readonly velocity: Vec3;
  readonly spin: Vec3;
}

export interface BodyPlan<Layer extends string = string> extends Partial<RigidMotion> {
  readonly motion: Motion;
  readonly layer: Layer;
  readonly parts: readonly Part[];
  readonly kilograms: number;
  readonly matter: Matter;
  readonly drag?: Drag;
  readonly land?: Land;
}

export interface Felt {
  readonly point: Vec3;
  readonly met: Met | null;
  readonly age: number;
}

export interface Body {
  readonly id: BodyId;
  readonly motion: Motion;
  readonly layer: string;
  readonly matter: Matter;
  readonly drag: Drag;
  readonly land: Land | undefined;
  readonly parts: readonly Part[];
  readonly feelers: readonly Feeler[];
  readonly reach: number;
  readonly middle: Vec3;
  readonly kilograms: number;
  readonly lightness: number;
  readonly turnsHard: Tensor;
  readonly turnsEasily: Tensor;
  slot: number;
  at: Vec3;
  turn: Quaternion;
  velocity: Vec3;
  spin: Vec3;
  ease: Tensor;
  force: Vec3;
  twist: Vec3;
  isAsleep: boolean;
  isTouching: boolean;
  stillFor: number;
  awakeFor: number;
  felt: readonly (Felt | undefined)[];
}

export type BodyState = Pick<Body, 'at' | 'turn' | 'velocity' | 'spin' | 'ease' | 'force' | 'twist' | 'isAsleep' | 'isTouching' | 'stillFor' | 'awakeFor' | 'felt'>;

export const NO_DRAG: Drag = { through: 0, turning: 0, touching: 0 };
const STILL: Vec3 = [0, 0, 0];
const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const STANDS_STILL = 1e-12;

export function createBody(id: BodyId, plan: BodyPlan): Body {
  const { motion, layer, matter, drag = NO_DRAG, land, kilograms, at = STILL, turn = NO_TURN, velocity = STILL, spin = STILL } = plan;
  const { middle, tensor } = weighed(plan.parts, kilograms);
  const parts = plan.parts.map((part) => movedPart(part, scale(middle, -1)));
  const isDynamic = motion === 'dynamic';
  const turnsEasily = isDynamic ? inverted(tensor) : NO_TENSOR;
  const arm = rotateByQuaternion(turn, middle);
  return {
    id, motion, layer, matter, drag, land, parts, middle, kilograms, turnsEasily, turn, spin,
    feelers: isDynamic ? feelersOf(parts) : [],
    reach: Math.max(...parts.map(farthestIn)),
    lightness: isDynamic ? 1 / kilograms : 0,
    turnsHard: tensor,
    slot: 0,
    at: add(at, arm),
    velocity: add(velocity, cross(spin, arm)),
    ease: turnedTensor(turnsEasily, turn),
    force: STILL,
    twist: STILL,
    isAsleep: motion === 'static',
    isTouching: false,
    stillFor: 0,
    awakeFor: 0,
    felt: [],
  };
}

export const stateOf = ({ at, turn, velocity, spin, ease, force, twist, isAsleep, isTouching, stillFor, awakeFor, felt }: Body): BodyState => ({ at, turn, velocity, spin, ease, force, twist, isAsleep, isTouching, stillFor, awakeFor, felt });

export const placedParts = ({ parts, at, turn }: Body): readonly Part[] => parts.map((part) => placedPart(part, at, turn));

export const speedAt = ({ at, velocity, spin }: Body, point: Vec3): Vec3 => add(velocity, cross(spin, sub(point, at)));

export function motionOf({ at, turn, velocity, spin, middle }: Body): RigidMotion {
  const arm = rotateByQuaternion(turn, middle);
  return { at: sub(at, arm), turn, velocity: sub(velocity, cross(spin, arm)), spin };
}

export function setMotion(body: Body, { at, turn, velocity, spin }: RigidMotion): void {
  const arm = rotateByQuaternion(turn, body.middle);
  [body.at, body.turn, body.velocity, body.spin] = [add(at, arm), turn, add(velocity, cross(spin, arm)), spin];
  body.ease = turnedTensor(body.turnsEasily, turn);
}

export function kick(body: Body, impulse: Vec3, point: Vec3): void {
  body.velocity = add(body.velocity, scale(impulse, body.lightness));
  body.spin = add(body.spin, applied(body.ease, cross(sub(point, body.at), impulse)));
}

export function tumbled({ turn, spin, turnsHard }: Body, seconds: number): Vec3 {
  const own = rotateByQuaternion(undone(turn), spin);
  const whirl = applied(turnsHard, own);
  const twist = scale(cross(own, whirl), seconds);
  const columns = AXES.map((axis) => add(applied(turnsHard, axis), scale(sub(cross(own, applied(turnsHard, axis)), cross(whirl, axis)), seconds))) as [Vec3, Vec3, Vec3];
  return rotateByQuaternion(turn, sub(own, solved(columns, twist)));
}

export function goOn(body: Body, seconds: number): void {
  body.at = add(body.at, scale(body.velocity, seconds));
  body.turn = spunBy(body.turn, body.spin, seconds);
  if (body.motion === 'dynamic') body.ease = turnedTensor(body.turnsEasily, body.turn);
}

export const isLed = ({ motion, velocity, spin }: Body): boolean => motion === 'kinematic' && dot(velocity, velocity) + dot(spin, spin) > STANDS_STILL;
