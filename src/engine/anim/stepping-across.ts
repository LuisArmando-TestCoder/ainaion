/** @central A body that steps from one standing place to another, one foot after the other: onto the hoverboard and down from it. Both ends may move. The trunk passes over from the one pose to the other as the weight does, the foot next to the goal goes first, the other stays where it stood until the weight is off it, and the hips sink as far as the legs need to reach both. `STEPPING_ACROSS` holds when each foot leaves and arrives, as shares of the whole step. */
import { LIMB, SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { footPlaceOf } from '../body/arranged.ts';
import { enforceWithTurningHips, type MutablePose } from '../body/joint-limits.ts';
import { blendedBodily } from '../body/pose-blend.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export const STEPPING_ACROSS = {
  first: [0.08, 0.42],
  weight: [0.26, 0.76],
  second: [0.58, 0.94],
  lifts: 0.1,
  toesDrop: 0.55,
  reaches: 0.985,
  sinksAtMost: 0.34,
} as const;

export interface Crossing {
  readonly from: BodyPose;
  readonly to: BodyPose;
  readonly left: BodyPose;
  readonly first: Side;
  readonly up: Vec3;
  readonly share: number;
  readonly floorAt: (at: Vec3) => number;
}

const LEG = (LIMB.thigh + LIMB.shin) * STEPPING_ACROSS.reaches;
const OTHER: Readonly<Record<Side, Side>> = { L: 'R', R: 'L' };

export const weightAcross = (share: number): number => smoothstep(STEPPING_ACROSS.weight[0], STEPPING_ACROSS.weight[1], share);
export function footAcross(share: number, isFirst: boolean): number {
  const [leaves, arrives] = STEPPING_ACROSS[isFirst ? 'first' : 'second'];
  return smoothstep(leaves, arrives, share);
}

export interface FootGoal {
  readonly ankle: Vec3;
  readonly foot: Vec3;
}

function withinReach(hip: Vec3, ankle: Vec3): Vec3 {
  const away = sub(ankle, hip);
  const metres = length(away);
  return metres > LEG ? add(hip, scale(away, LEG / metres)) : ankle;
}

function sinking(pose: BodyPose, goals: Readonly<Record<Side, FootGoal>>, up: Vec3): number {
  const needed = SIDES.map((side) => {
    const away = sub(pose[`hip${side}`], goals[side].ankle);
    const over = dot(away, up);
    const aside = Math.min(LEG, length(tangentPart(away, up)));
    return over - Math.sqrt(LEG * LEG - aside * aside);
  });
  return Math.max(0, Math.min(STEPPING_ACROSS.sinksAtMost, Math.max(...needed)));
}

export function standingOn(pose: BodyPose, goals: Readonly<Record<Side, FootGoal>>, up: Vec3): BodyPose {
  const sinks = scale(up, -sinking(pose, goals, up));
  const body = Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, add(at, sinks)])) as unknown as MutablePose;
  SIDES.forEach((side) => {
    const hip = body[`hip${side}`];
    const leg = solveTwoBone(hip, withinReach(hip, goals[side].ankle), LIMB.thigh, LIMB.shin, sub(body[`knee${side}`], mix(hip, body[`ankle${side}`], 0.5)));
    body[`knee${side}`] = leg.middle;
    body[`ankle${side}`] = leg.end;
    body[`toe${side}`] = add(leg.end, goals[side].foot);
  });
  enforceWithTurningHips(body);
  return body;
}

export function steppedAcross({ from, to, left, first, up, share, floorAt }: Crossing): BodyPose {
  const body = blendedBodily(from, to, weightAcross(share));
  const { lifts, toesDrop } = STEPPING_ACROSS;
  const goal = (side: Side): FootGoal => {
    const across = footAcross(share, side === first);
    const [stood, stands] = [footPlaceOf(left, side), footPlaceOf(to, side)];
    const straight = mix(withinReach(body[`hip${side}`], stood.ankle), stands.ankle, across);
    const highest = Math.max(dot(stood.ankle, up), dot(stands.ankle, up)) + lifts;
    const arched = Math.sin(Math.PI * across) * Math.max(lifts, highest - dot(straight, up));
    const ankle = add(straight, scale(up, arched));
    const least = floorAt(ankle) + LIMB.ankleHeight;
    const foot = mix(stood.foot, stands.foot, across);
    const aside = normalize(cross(up, foot));
    return { ankle: add(ankle, scale(up, Math.max(0, least - dot(ankle, up)))), foot: rotateAround(foot, aside, toesDrop * Math.sin(Math.PI * Math.min(1, across * 1.6)) * (across < 0.625 ? 1 : 0)) };
  };
  return standingOn(body, { [first]: goal(first), [OTHER[first]]: goal(OTHER[first]) } as Record<Side, FootGoal>, up);
}
