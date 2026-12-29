/** @central The shapes a body takes while it falls. A shape says where every bone points: `out` swings a limb from hanging down, sideways and up over the head, `ahead` brings it before the belly or behind the back, and the trunk arches and nods. FALL_SHAPES holds them all, in degrees. Every angle hangs on a spring of its own, so no shape is ever snapped into, and `shapedBody` builds the skeleton from the angles with its weight at the middle. */
import { descendants, LIMB, REST_POSE, SIDES, sideSign, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { enforceLimits, rotateSubtree, type MutablePose } from '../body/joint-limits.ts';
import { massCentre } from '../body/mass-centre.ts';
import { add, scale, sub, type Vec3 } from '../math/vec3.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from './second-order.ts';

type Pointing = readonly [out: number, ahead: number];
type Shin = readonly [out: number, ahead: number, flex: number];

interface HalfShape {
  readonly upperArm: Pointing;
  readonly forearm: Pointing;
  readonly thigh: Pointing;
  readonly shin: Shin;
}

export interface FallShape extends HalfShape {
  readonly trunk: readonly [arch: number, nod: number];
  readonly left?: Partial<HalfShape>;
}

export const FALL_SHAPES = {
  spread: { trunk: [16, -30], upperArm: [98, -8], forearm: [156, 4], thigh: [24, -6], shin: [16, -48, 30] },
  track: { trunk: [6, -34], upperArm: [34, -20], forearm: [26, -14], thigh: [9, -4], shin: [9, -8, 14] },
  arrow: { trunk: [4, -6], upperArm: [12, -10], forearm: [6, -4], thigh: [3, 0], shin: [3, -3, 10] },
  flare: { trunk: [10, -8], upperArm: [118, 10], forearm: [132, 18], thigh: [32, 16], shin: [26, -30, 45] },
  ready: { trunk: [-4, 6], upperArm: [74, 16], forearm: [92, 40], thigh: [12, 22], shin: [10, -16, 70] },
  tuck: { trunk: [-44, 34], upperArm: [16, 40], forearm: [-6, 50], thigh: [7, 114], shin: [4, -38, 40] },
  pike: { trunk: [-34, 20], upperArm: [10, 92], forearm: [4, 98], thigh: [3, 104], shin: [3, 100, 16] },
  layout: { trunk: [22, -20], upperArm: [150, -6], forearm: [162, -4], thigh: [4, -10], shin: [4, -16, 10] },
  swan: { trunk: [24, -34], upperArm: [92, -14], forearm: [96, -10], thigh: [3, -10], shin: [3, -14, 8] },
  pencil: { trunk: [0, 0], upperArm: [16, 22], forearm: [-106, 34], thigh: [2, 2], shin: [2, -2, 12] },
  helix: { trunk: [8, -12], upperArm: [164, 4], forearm: [172, 4], thigh: [4, 0], shin: [3, -4, 10], left: { upperArm: [22, 30], forearm: [-104, 36], thigh: [10, 66], shin: [2, -52, 14] } },
  star: { trunk: [10, -14], upperArm: [128, 0], forearm: [130, 0], thigh: [36, 0], shin: [36, -4, 12] },
} as const satisfies Record<string, FallShape>;

export type FallShapeName = keyof typeof FALL_SHAPES;

export const SHAPE_SPRING: Motion = { frequency: 1.9, damping: 0.86, response: 0.3 };
export const LIMBS_YIELD = { arm: 105, forearm: 60, thigh: 520, shin: 300, most: 0.5 } as const;

const DEGREE = Math.PI / 180;
const PARTS = ['trunk', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'thighL', 'thighR', 'shinL', 'shinR'] as const;
export type BodyPart = (typeof PARTS)[number];
export type PartAngles = Readonly<Record<BodyPart, Vec3>>;
export type ShapeSprings = Readonly<Record<BodyPart, SecondOrder>>;

const eachPart = <T>(value: (part: BodyPart) => T): Readonly<Record<BodyPart, T>> => Object.fromEntries(PARTS.map((part) => [part, value(part)])) as Readonly<Record<BodyPart, T>>;

const inRadians = ([a, b, c = 0]: readonly number[]): Vec3 => [a! * DEGREE, b! * DEGREE, c * DEGREE];

export function anglesOf(name: FallShapeName): PartAngles {
  const shape: FallShape = FALL_SHAPES[name];
  const limb = (part: keyof HalfShape, side: Side): Vec3 => inRadians((side === 'L' ? shape.left?.[part] : undefined) ?? shape[part]);
  return {
    trunk: inRadians(shape.trunk),
    upperArmL: limb('upperArm', 'L'), upperArmR: limb('upperArm', 'R'),
    forearmL: limb('forearm', 'L'), forearmR: limb('forearm', 'R'),
    thighL: limb('thigh', 'L'), thighR: limb('thigh', 'R'),
    shinL: limb('shin', 'L'), shinR: limb('shin', 'R'),
  };
}

export const movedAngles = (angles: PartAngles, by: Partial<PartAngles>): PartAngles => eachPart((part) => (by[part] ? add(angles[part], by[part]) : angles[part]));
export const settledShape = (angles: PartAngles): ShapeSprings => eachPart((part) => settleAt(angles[part]));
export const stepShape = (springs: ShapeSprings, goal: PartAngles, seconds: number): ShapeSprings => eachPart((part) => stepSecondOrder(springs[part], SHAPE_SPRING, goal[part], seconds));
export const shownAngles = (springs: ShapeSprings): PartAngles => eachPart((part) => springs[part].value);

const pointing = (side: Side, out: number, ahead: number): Vec3 => [sideSign(side) * Math.sin(out) * Math.cos(ahead), -Math.cos(out) * Math.cos(ahead), Math.sin(ahead)];

const RIGHT: Vec3 = [1, 0, 0];

export interface Yielding {
  readonly pivot: Joint;
  readonly root: Joint;
  readonly axis: Vec3;
  readonly angle: number;
}

export function centred(pose: BodyPose): BodyPose {
  const centre = massCentre(pose);
  return Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, sub(at, centre)])) as unknown as BodyPose;
}

export function shapedBody(angles: PartAngles, yielding: readonly Yielding[] = []): BodyPose {
  const pose = { ...REST_POSE } as MutablePose;
  const [arch, nod] = angles.trunk;
  rotateSubtree(pose, 'chest', pose.belly, RIGHT, -arch);
  rotateSubtree(pose, 'head', pose.neck, RIGHT, nod);
  const swung = (from: Joint, to: Joint, along: Vec3, long: number): void => {
    pose[to] = add(pose[from], scale(along, long));
  };
  SIDES.forEach((side) => {
    const [upperArm, forearm, thigh, shin] = [angles[`upperArm${side}`], angles[`forearm${side}`], angles[`thigh${side}`], angles[`shin${side}`]];
    swung(`shoulder${side}`, `elbow${side}`, pointing(side, upperArm[0], upperArm[1]), LIMB.upperArm);
    swung(`elbow${side}`, `wrist${side}`, pointing(side, forearm[0], forearm[1]), LIMB.forearm);
    swung(`wrist${side}`, `hand${side}`, pointing(side, forearm[0], forearm[1]), LIMB.hand);
    swung(`hip${side}`, `knee${side}`, pointing(side, thigh[0], thigh[1]), LIMB.thigh);
    swung(`knee${side}`, `ankle${side}`, pointing(side, shin[0], shin[1]), LIMB.shin);
    swung(`ankle${side}`, `toe${side}`, pointing(side, shin[0], shin[1] + shin[2]), LIMB.foot);
  });
  yielding.forEach(({ pivot, root, axis, angle }) => rotateSubtree(pose, root, pose[pivot], axis, angle));
  enforceLimits(pose);
  return centred(pose);
}

export const LIMB_ROOTS = SIDES.flatMap((side) => [
  { pivot: `shoulder${side}`, root: `elbow${side}`, stiff: LIMBS_YIELD.arm },
  { pivot: `elbow${side}`, root: `wrist${side}`, stiff: LIMBS_YIELD.forearm },
  { pivot: `hip${side}`, root: `knee${side}`, stiff: LIMBS_YIELD.thigh },
  { pivot: `knee${side}`, root: `ankle${side}`, stiff: LIMBS_YIELD.shin },
] as const).map((limb) => ({ ...limb, moves: new Set<Joint>(descendants(limb.root)) }));
