/** @central A body falling free, as one thing with weight and spin. The one gravity pulls it, the air pushes on every limb of the pose it really has, and what is left turns it about its weight: drawn up small it whirls faster, spread out it slows. It steers with its limbs alone, so `steadied` may ask for no more twist than the passing air can give, and at the top of a fall, where nothing passes yet, it can hardly turn at all. */
import type { BodyPose, Joint } from '../body/anatomy.ts';
import { turningInertia } from '../body/mass-centre.ts';
import { LIMB_ROOTS, LIMBS_YIELD, type Yielding } from '../anim/falling-shapes.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { joined, turnAbout, undone, unitTurn } from '../math/quaternion.ts';
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { pressOf } from '../world/air.ts';
import { type AirLoad, dragOn } from './body-drag.ts';

export const FREE_FALL = {
  kilograms: 74,
  grips: { area: 0.42, arm: 0.42, atLeast: 7 },
  feels: 0.35,
  holds: { stiffness: 5.5, damping: 9 },
  spinFastest: 16,
  flutter: { from: 300, full: 2600, radians: 0.05, hertz: 7.3 },
} as const;

export interface FallingBody {
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly turn: Quaternion;
  readonly spin: Vec3;
}

export interface FallAir {
  readonly density: number;
  readonly wind: Vec3;
  readonly pull: Vec3;
}

export interface Wanted {
  readonly turn: Quaternion;
  readonly spin: Vec3;
}

export interface Fallen {
  readonly body: FallingBody;
  readonly loads: readonly AirLoad[];
  readonly press: number;
  readonly twist: Vec3;
}

const within = (vector: Vec3, most: number): Vec3 => {
  const size = length(vector);
  return size > most ? scale(vector, most / size) : vector;
};

export const twistFrom = (press: number): number => FREE_FALL.grips.atLeast + press * FREE_FALL.grips.area * FREE_FALL.grips.arm;

export function turnedApart(from: Quaternion, to: Quaternion): Vec3 {
  const [x, y, z, w] = joined(to, undone(from));
  const sign = w < 0 ? -1 : 1;
  const half = Math.hypot(x, y, z);
  if (half < 1e-9) return [0, 0, 0];
  return scale([x, y, z], (sign * 2 * Math.atan2(half, Math.abs(w))) / half);
}

export const heaviness = (pose: BodyPose, axis: Vec3): number => FREE_FALL.kilograms * turningInertia(pose, axis);

function whirled(spin: Vec3, before: BodyPose, after: BodyPose): Vec3 {
  if (length(spin) < 1e-6) return spin;
  const axis = normalize(spin);
  return scale(spin, turningInertia(before, axis) / turningInertia(after, axis));
}

export const turnedPose = (pose: BodyPose, turn: Quaternion): BodyPose => Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, rotateByQuaternion(turn, at)])) as unknown as BodyPose;

const spunBy = (turn: Quaternion, spin: Vec3, seconds: number): Quaternion => {
  const angle = length(spin) * seconds;
  return angle < 1e-9 ? turn : unitTurn(joined(turnAbout(normalize(spin), angle), turn));
};

export function stepFreeFall(body: FallingBody, shape: BodyPose, shapeBefore: BodyPose, wanted: Wanted | null, { density, wind, pull }: FallAir, seconds: number): Fallen {
  const { kilograms, feels, holds, spinFastest } = FREE_FALL;
  const pose = turnedPose(shape, body.turn);
  const through = sub(body.velocity, wind);
  const press = pressOf(density, length(through));
  const spin = whirled(body.spin, turnedPose(shapeBefore, body.turn), pose);
  const drag = dragOn(pose, [0, 0, 0], { through, spin }, density);
  const asked = wanted ? sub(add(wanted.spin, scale(turnedApart(body.turn, wanted.turn), holds.stiffness)), spin) : ([0, 0, 0] as const);
  const wish = length(asked);
  const twist = wish < 1e-9 ? ([0, 0, 0] as const) : within(scale(asked, holds.damping * heaviness(pose, scale(asked, 1 / wish))), twistFrom(press));
  const turning = add(twist, scale(drag.twist, feels));
  const force = length(turning);
  const quickened = force < 1e-9 ? spin : add(spin, scale(turning, seconds / heaviness(pose, scale(turning, 1 / force))));
  const nextSpin = within(quickened, spinFastest);
  const velocity = add(body.velocity, scale(add(pull, scale(drag.force, 1 / kilograms)), seconds));
  return { body: { at: add(body.at, scale(velocity, seconds)), velocity, turn: spunBy(body.turn, nextSpin, seconds), spin: nextSpin }, loads: drag.loads, press, twist };
}

const CAPSULES_OF: Readonly<Partial<Record<Joint, readonly number[]>>> = {
  elbowL: [3, 4, 5], wristL: [4, 5], kneeL: [0, 1, 2], ankleL: [1, 2],
  elbowR: [10, 11, 12], wristR: [11, 12], kneeR: [7, 8, 9], ankleR: [8, 9],
};

export function yieldingLimbs(pose: BodyPose, loads: readonly AirLoad[], turn: Quaternion, press: number, now: number): readonly Yielding[] {
  const back = undone(turn);
  const { from, full, radians, hertz } = FREE_FALL.flutter;
  const flutters = radians * Math.max(0, Math.min(1, (press - from) / (full - from)));
  return LIMB_ROOTS.flatMap(({ pivot, root, stiff }, index) => {
    const bend = CAPSULES_OF[root]!.reduce<Vec3>((sum, each) => {
      const load = loads[each];
      return load ? add(sum, cross(sub(load.at, pose[pivot]), load.force)) : sum;
    }, [0, 0, 0]);
    const size = length(bend);
    if (size < 1e-6) return [];
    const beat = Math.sin(2 * Math.PI * hertz * (1 + 0.13 * index) * now + index * 2.4) * Math.sin(1.7 * now + index);
    const axis = normalize(rotateByQuaternion(back, bend));
    return [{ pivot, root, axis, angle: Math.min(LIMBS_YIELD.most, size / stiff) + flutters * beat }];
  });
}
