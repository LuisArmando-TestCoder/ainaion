/** @central The hand raised against a strong wind, or both hands against the storm of the tree of light. The hand travels in an arc in front of the body and the arm is solved again at every point of it, so its bones keep their true length on the way up and on the way down. It goes up in a real gale and stays up until the wind has clearly dropped, so a gusty wind never leaves it hovering halfway. In a wind from the side or from behind the hand still stays in front of the face, where the elbow can follow. */
import { LIMB, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { frameOf, orthogonalTo, toLocal, toWorld, type Frame } from '../body/frames.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { add, cross, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const SHIELD = {
  raisesAtNeed: 0.55,
  lowersAtNeed: 0.12,
  raiseFrom: 9,
  fullAt: 14,
  riseSeconds: 0.35,
  dropSeconds: 0.7,
  swapMargin: 0.3,
  lowered: 0.05,
  handAhead: 0.24,
  handAside: 0.07,
  handBelowHead: 0.01,
  farthestOut: 0.55,
  elbowOut: 0.3,
  passesAhead: 0.36,
  passesAside: 0.1,
  passesBelow: 0.12,
  fromBehind: -0.45,
  fromAhead: 0.05,
} as const;

export interface ShieldState {
  readonly raise: number;
  readonly braced: boolean;
  readonly side: Side;
  readonly other: number;
}

export const UNSHIELDED: ShieldState = { raise: 0, braced: false, side: 'R', other: 0 };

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

export function stepShield(state: ShieldState, wind: Vec3, pose: BodyPose, free: boolean, seconds: number, withBoth = false): ShieldState {
  const frame = frameOf(pose, 'chest');
  const windward = windwardSide(wind, frame, state.side);
  const lowered = Math.max(state.raise, state.other) < SHIELD.lowered;
  const side = lowered ? windward : state.side;
  const need = free && (withBoth || side === windward) ? shieldNeed(wind, frame) : 0;
  const braced = need > (state.braced ? SHIELD.lowersAtNeed : SHIELD.raisesAtNeed);
  const toward = (raise: number, isUp: boolean): number => raise + (Number(isUp) - raise) * (1 - Math.exp(-seconds / (isUp ? SHIELD.riseSeconds : SHIELD.dropSeconds)));
  return { raise: toward(state.raise, braced), braced, side, other: toward(state.other, braced && withBoth) };
}

export function shieldGoal(pose: BodyPose, wind: Vec3, side: Side): Vec3 {
  const frame = frameOf(pose, 'chest');
  const outward = scale(frame.right, sideSign(side));
  const windward = scale(wind, -1);
  const angle = Math.atan2(dot(windward, outward), dot(windward, frame.forward));
  const reached = Math.max(0, Math.min(SHIELD.farthestOut, angle));
  const from = add(scale(frame.forward, Math.cos(reached)), scale(outward, Math.sin(reached)));
  const aside = scale(outward, SHIELD.handAside);
  return add(pose.head, add(scale(from, SHIELD.handAhead), add(aside, scale(frame.up, -SHIELD.handBelowHead))));
}

interface Arm {
  readonly shoulder: Vec3;
  readonly elbow: Vec3;
  readonly wrist: Vec3;
  readonly hand: Vec3;
}

function forearmFrame(arm: Arm, pole: Vec3): Frame {
  const up = normalize(sub(arm.wrist, arm.elbow));
  const right = normalize(cross(sub(arm.wrist, arm.shoulder), pole));
  return { right, up, forward: cross(right, up) };
}

function alongArc(from: Vec3, by: Vec3, to: Vec3, share: number): Vec3 {
  return mix(mix(from, by, share), mix(by, to, share), share);
}

export function shieldedPose(pose: BodyPose, { raise, side, other }: ShieldState, wind: Vec3): BodyPose {
  return armRaised(armRaised(pose, side, raise, wind), side === 'R' ? 'L' : 'R', other, wind);
}

function armRaised(pose: BodyPose, side: Side, raise: number, wind: Vec3): BodyPose {
  if (raise < 1e-3 || length(wind) < 1e-6) return pose;
  const frame = frameOf(pose, 'chest');
  const outward = scale(frame.right, sideSign(side));
  const hanging: Arm = { shoulder: pose[`shoulder${side}`], elbow: pose[`elbow${side}`], wrist: pose[`wrist${side}`], hand: pose[`hand${side}`] };
  const { shoulder } = hanging;
  const share = smooth(raise);
  const solved = (wrist: Vec3, pole: Vec3, upper: number, lower: number): Arm => {
    const { middle, end } = solveTwoBone(shoulder, wrist, upper, lower, pole);
    return { shoulder, elbow: middle, wrist: end, hand: end };
  };
  const goal = shieldGoal(pose, wind, side);
  const raisedPole = normalize(sub(scale(outward, SHIELD.elbowOut), frame.up));
  const hangingPole = normalize(orthogonalTo(sub(hanging.elbow, shoulder), normalize(sub(hanging.wrist, shoulder))));
  const raised = solved(goal, raisedPole, LIMB.upperArm, LIMB.forearm);
  const passing = add(shoulder, add(scale(frame.forward, SHIELD.passesAhead), add(scale(outward, SHIELD.passesAside), scale(frame.up, -SHIELD.passesBelow))));
  const pole = normalize(mix(hangingPole, raisedPole, share));
  const arm = solved(alongArc(hanging.wrist, passing, goal, share), pole, length(sub(hanging.elbow, shoulder)), length(sub(hanging.wrist, hanging.elbow)));
  const palm = normalize(sub(frame.up, scale(outward, 0.6)));
  const hangs = toLocal(forearmFrame(hanging, hangingPole), sub(hanging.hand, hanging.wrist));
  const shields = scale(toLocal(forearmFrame(raised, raisedPole), palm), LIMB.hand);
  const hand = scale(normalize(mix(hangs, shields, share)), length(hangs) + (LIMB.hand - length(hangs)) * share);
  return {
    ...pose,
    [`elbow${side}`]: arm.elbow,
    [`wrist${side}`]: arm.wrist,
    [`hand${side}`]: add(arm.wrist, toWorld(forearmFrame(arm, pole), hand)),
  };
}
