import { LIMB, sideSign, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { frameOf, orthogonalTo, type Frame } from '../body/frames.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { add, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const SHIELD = {
  raiseFrom: 9,
  fullAt: 14,
  riseSeconds: 0.35,
  dropSeconds: 0.7,
  swapMargin: 0.3,
  lowered: 0.05,
  handAhead: 0.24,
  handAside: 0.07,
  handBelowHead: 0.01,
  fromBehind: -0.45,
  fromAhead: 0.05,
} as const;

export interface ShieldState {
  readonly raise: number;
  readonly side: Side;
}

export const UNSHIELDED: ShieldState = { raise: 0, side: 'R' };

const smooth = (value: number): number => value * value * (3 - 2 * value);
const between = (from: number, to: number, value: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

export function windwardSide(wind: Vec3, frame: Frame, current: Side): Side {
  const fromRight = -dot(normalize(wind), frame.right);
  if (Math.abs(fromRight) < SHIELD.swapMargin) return current;
  return fromRight > 0 ? 'R' : 'L';
}

export function shieldNeed(wind: Vec3, frame: Frame): number {
  const flat = orthogonalTo(wind, frame.up);
  const speed = length(flat);
  if (speed < 1e-6) return 0;
  const facing = -dot(flat, frame.forward) / speed;
  return between(SHIELD.raiseFrom, SHIELD.fullAt, speed) * between(SHIELD.fromBehind, SHIELD.fromAhead, facing);
}

export function stepShield(state: ShieldState, wind: Vec3, pose: BodyPose, free: boolean, seconds: number): ShieldState {
  const frame = frameOf(pose, 'chest');
  const windward = windwardSide(wind, frame, state.side);
  const lowered = state.raise < SHIELD.lowered;
  const side = lowered ? windward : state.side;
  const need = free && side === windward ? shieldNeed(wind, frame) : 0;
  const pace = need > state.raise ? SHIELD.riseSeconds : SHIELD.dropSeconds;
  return { raise: state.raise + (need - state.raise) * (1 - Math.exp(-seconds / pace)), side };
}

export function shieldGoal(pose: BodyPose, wind: Vec3, side: Side): Vec3 {
  const frame = frameOf(pose, 'chest');
  const from = normalize(scale(orthogonalTo(wind, frame.up), -1));
  const aside = scale(frame.right, sideSign(side) * SHIELD.handAside);
  return add(pose.head, add(scale(from, SHIELD.handAhead), add(aside, scale(frame.up, -SHIELD.handBelowHead))));
}

export function shieldedPose(pose: BodyPose, state: ShieldState, wind: Vec3): BodyPose {
  if (state.raise < 1e-3 || length(wind) < 1e-6) return pose;
  const frame = frameOf(pose, 'chest');
  const shoulder = pose[`shoulder${state.side}` as Joint];
  const pole = sub(scale(frame.right, sideSign(state.side) * 0.8), frame.up);
  const arm = solveTwoBone(shoulder, shieldGoal(pose, wind, state.side), LIMB.upperArm, LIMB.forearm, pole);
  const palm = normalize(add(frame.up, scale(frame.right, -sideSign(state.side) * 0.6)));
  const raised = { elbow: arm.middle, wrist: arm.end, hand: add(arm.end, scale(palm, LIMB.hand)) };
  const share = smooth(state.raise);
  return {
    ...pose,
    [`elbow${state.side}`]: mix(pose[`elbow${state.side}` as Joint], raised.elbow, share),
    [`wrist${state.side}`]: mix(pose[`wrist${state.side}` as Joint], raised.wrist, share),
    [`hand${state.side}`]: mix(pose[`hand${state.side}` as Joint], raised.hand, share),
  };
}
