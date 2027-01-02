/** @central How the being's weight is spread over its body: each segment's share of the whole, where along the bone it sits and how far it reaches round that point, after Winter's tables for a person. `massCentre` says where the body balances and `turningInertia` how hard it is to turn, so a jump can move the one along a parabola and a somersault can speed up by making the other small. `weightAbove` is the weight that water does not carry: a body floats, so only what rises out of it weighs. */
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, mix, scale, sub, type Vec3 } from '../math/vec3.ts';
import { SIDES, type BodyPose, type Joint, type Side } from './anatomy.ts';

interface Segment {
  readonly from: Joint;
  readonly to: Joint;
  readonly share: number;
  readonly along: number;
  readonly spread: number;
}

const TRUNK: readonly Segment[] = [
  { from: 'neck', to: 'head', share: 0.081, along: 1, spread: 0.5 },
  { from: 'chest', to: 'neck', share: 0.216, along: 0.3, spread: 0.6 },
  { from: 'belly', to: 'chest', share: 0.139, along: 0.5, spread: 0.45 },
  { from: 'pelvis', to: 'belly', share: 0.142, along: 0.3, spread: 0.8 },
];

export const SEGMENTS: readonly Segment[] = [
  ...TRUNK,
  ...SIDES.flatMap((side): Segment[] => [
    { from: `shoulder${side}`, to: `elbow${side}`, share: 0.028, along: 0.436, spread: 0.322 },
    { from: `elbow${side}`, to: `wrist${side}`, share: 0.016, along: 0.43, spread: 0.303 },
    { from: `wrist${side}`, to: `hand${side}`, share: 0.006, along: 0.506, spread: 0.297 },
    { from: `hip${side}`, to: `knee${side}`, share: 0.1, along: 0.433, spread: 0.323 },
    { from: `knee${side}`, to: `ankle${side}`, share: 0.0465, along: 0.433, spread: 0.302 },
    { from: `ankle${side}`, to: `toe${side}`, share: 0.0145, along: 0.5, spread: 0.475 },
  ]),
];

const middleOf = (pose: BodyPose, { from, to, along }: Segment): Vec3 => mix(pose[from], pose[to], along);

export function massCentre(pose: BodyPose): Vec3 {
  return SEGMENTS.reduce<Vec3>((sum, segment) => add(sum, scale(middleOf(pose, segment), segment.share)), [0, 0, 0]);
}

const SURFACES_OVER = 0.12;

export function weightAbove(pose: BodyPose, overWater: (at: Vec3) => number): { readonly centre: Vec3; readonly share: number } {
  const dry = SEGMENTS.map((segment) => {
    const at = middleOf(pose, segment);
    return { at, share: segment.share * smoothstep(-SURFACES_OVER, SURFACES_OVER, overWater(at)) };
  });
  const share = dry.reduce((sum, each) => sum + each.share, 0);
  return { centre: share > 1e-6 ? scale(dry.reduce<Vec3>((sum, each) => add(sum, scale(each.at, each.share)), [0, 0, 0]), 1 / share) : massCentre(pose), share };
}

export function turningInertia(pose: BodyPose, axis: Vec3): number {
  const centre = massCentre(pose);
  return SEGMENTS.reduce((sum, segment) => {
    const arm = sub(middleOf(pose, segment), centre);
    const spread = segment.spread * length(sub(pose[segment.to], pose[segment.from]));
    return sum + segment.share * (dot(arm, arm) - dot(arm, axis) ** 2 + spread ** 2);
  }, 0);
}

export function angularMomentum(before: BodyPose, after: BodyPose, seconds: number): Vec3 {
  const [from, to] = [massCentre(before), massCentre(after)];
  const travelled = sub(to, from);
  return SEGMENTS.reduce<Vec3>((sum, segment) => {
    const at = middleOf(after, segment);
    const moved = sub(sub(at, middleOf(before, segment)), travelled);
    return add(sum, scale(cross(sub(at, to), moved), segment.share / seconds));
  }, [0, 0, 0]);
}

export interface ArmWeight {
  readonly arm: { readonly weighs: number; readonly reaches: number };
  readonly rest: readonly [at: Vec3, share: number];
}

export function armWeight(pose: BodyPose, side: Side): ArmWeight {
  const bones: readonly Joint[] = [`shoulder${side}`, `elbow${side}`, `wrist${side}`];
  const ofArm = SEGMENTS.filter(({ from }) => bones.includes(from));
  const weighs = ofArm.reduce((sum, { share }) => sum + share, 0);
  const moment = ofArm.reduce<{ readonly out: number; readonly sum: number }>(({ out, sum }, { from, to, share, along }) => {
    const long = length(sub(pose[to], pose[from]));
    return { out: out + long, sum: sum + share * (out + along * long) };
  }, { out: 0, sum: 0 }).sum;
  const others = SEGMENTS.filter((segment) => !ofArm.includes(segment));
  const at = scale(others.reduce<Vec3>((sum, segment) => add(sum, scale(middleOf(pose, segment), segment.share)), [0, 0, 0]), 1 / (1 - weighs));
  return { arm: { weighs, reaches: moment / weighs }, rest: [at, 1 - weighs] };
}
