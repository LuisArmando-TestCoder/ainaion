/** @central An arm that leaves whatever it was doing to hold something. The rest of the body keeps its own pose, so the being can walk, run or jump with a staff in its hand. `share` says how far the arm has come to the bar: at 0 it is untouched, at 1 the hand is closed on it. `regrips` turns the hand over on the bar, thumb to the other end, as one does while lifting a staff overhead. */
import { LIMB, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { frameOf, toWorld } from '../body/frames.ts';
import { gripAround, handOnBar, type HandOnBar } from '../body/grip.ts';
import { blendedHand, openedHands, type HandsPose } from '../body/hands.ts';
import { limitExcess } from '../body/joint-limits.ts';
import { blendedPose } from '../body/pose-blend.ts';
import { solveTwoBone, type TwoBone } from '../body/two-bone.ts';
import { add, cross, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { ARM_LIMITS, inComfort, type HeldBar, type Reached } from './reaching.ts';

export const HOLDING = { elbow: [0.6, -1, -0.5], opens: 0.8, wristSpares: 4, halvings: 7, elbowsFollow: 14, elbowSpares: 14 } as const;

export function armHolding({ pose, hands }: Reached, side: Side, bar: HeldBar, share: number, regrips = 0): Reached {
  if (share <= 0) return { pose, hands };
  const sign = sideSign(side);
  const [shoulder, elbow, wrist, hand] = [`shoulder${side}`, `elbow${side}`, `wrist${side}`, `hand${side}`] as const;
  const root = pose[shoulder];
  const pole = toWorld(frameOf(pose, 'chest'), [HOLDING.elbow[0] * sign, HOLDING.elbow[1], HOLDING.elbow[2]]);
  const bent = (end: Vec3): TwoBone => solveTwoBone(root, end, LIMB.upperArm, LIMB.forearm, pole);
  const held = (thumbward: Vec3): HandOnBar => handOnBar({ ...bar, thumbward }, side, (end) => normalize(sub(end, bent(end).middle)), normalize(sub(bar.at, root)));
  const first = held(bar.thumbward);
  const last = regrips > 0 ? held(scale(bar.thumbward, -1)) : first;
  const along = normalize(mix(first.hand, last.hand, regrips));
  const palm = regrips > 0 ? rotateAround(first.palm, along, sign * Math.PI * regrips) : first.palm;
  const pointing = ({ middle, end }: TwoBone, eases: number): BodyPose => ({ ...pose, [elbow]: middle, [wrist]: end, [hand]: add(end, scale(normalize(mix(along, normalize(sub(end, middle)), eases)), LIMB.hand)) });
  const withArm = (bend: TwoBone): BodyPose => pointing(bend, 0);
  const wristStrain = (body: BodyPose): number => ARM_LIMITS[side].filter(({ pivot }) => pivot === wrist).reduce((sum, limit) => sum + limitExcess(body, limit), 0);
  const eased = (bend: TwoBone): BodyPose => {
    let [least, most] = [0, 1];
    if (wristStrain(withArm(bend)) < HOLDING.wristSpares) return withArm(bend);
    for (let halving = 0; halving < HOLDING.halvings; halving++) {
      const middle = (least + most) / 2;
      if (wristStrain(pointing(bend, middle)) < HOLDING.wristSpares) most = middle;
      else least = middle;
    }
    return pointing(bend, most);
  };
  const arm = inComfort(root, mix(first.wrist, last.wrist, regrips), [LIMB.upperArm, LIMB.forearm], pole, ARM_LIMITS[side], withArm);
  const loose = Math.max(Math.sin(Math.PI * Math.min(1, share)), Math.sin(Math.PI * regrips));
  const closed = blendedHand(hands[side], { shape: gripAround(bar.radius).shape, palm, held: 1 }, share);
  const opened: HandsPose = openedHands({ ...hands, [side]: closed }, loose * HOLDING.opens);
  return { pose: blendedPose(pose, eased(arm), share), hands: { ...hands, [side]: opened[side] } };
}

export type Elbows = Readonly<Record<Side, Vec3>>;

export const elbowsOf = ({ pose }: Pick<Reached, 'pose'>): Elbows => ({ L: sub(pose.elbowL, pose.shoulderL), R: sub(pose.elbowR, pose.shoulderR) });

export function withElbowsFollowing(body: Reached, before: Elbows, seconds: number): Reached {
  const slowly = 1 - Math.exp(-HOLDING.elbowsFollow * seconds);
  const pose = { ...body.pose };
  for (const side of ['L', 'R'] as const) {
    const [shoulder, elbow, wrist] = [body.pose[`shoulder${side}`], body.pose[`elbow${side}`], body.pose[`wrist${side}`]];
    const axis = normalize(sub(wrist, shoulder));
    const [was, goes] = [tangentPart(before[side], axis), tangentPart(sub(elbow, shoulder), axis)];
    if (length(was) < 1e-3 || length(goes) < 1e-3) continue;
    const swing = Math.atan2(dot(axis, cross(was, goes)), dot(was, goes));
    const strainOf = (point: Vec3): number => ARM_LIMITS[side].reduce((sum, limit) => sum + limitExcess({ ...body.pose, [`elbow${side}`]: point }, limit), 0);
    const spared = strainOf(elbow) + HOLDING.elbowSpares;
    for (const share of [slowly, 0.4, 0.6, 0.8]) {
      const point = solveTwoBone(shoulder, wrist, LIMB.upperArm, LIMB.forearm, rotateAround(goes, axis, -swing * (1 - share))).middle;
      if (strainOf(point) > spared) continue;
      pose[`elbow${side}`] = point;
      break;
    }
  }
  return { ...body, pose };
}
