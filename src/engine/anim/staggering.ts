/** @central What a body looks like that has lost its balance and fights for it. Nothing here is a drawn gesture: the feet are where the steps put them, the trunk tips with the weight, and the hands go out toward the side it falls to while the other arm swings up against it. `staggered` arranges the whole body around these measures, and the sprung limbs of physics/semi-rigid.ts swing about it. */
import { arranged, footPlaceOf, type FootPlace } from '../body/arranged.ts';
import { LIMB, REST_POSE, SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { massCentre } from '../body/mass-centre.ts';
import { rotateAround, type Vec3 } from '../math/vec3.ts';
import { targetPose } from './gait.ts';
import { swungArm } from './leaping.ts';

export const STAGGERING = {
  tips: { ahead: 0.24, back: 0.12, aside: 0.16, most: 0.75 },
  looksUp: 0.45,
  toesLift: 0.35,
  legStretches: 0.96,
  softKnees: 0.05,
  strides: { ahead: 0.52, back: 0.34, outward: 0.42, inward: 0.12 },
  arms: {
    ahead: { atEase: 0.25, perSpeed: 0.35, least: 0.2, most: 1.4 },
    out: { atEase: 0.65, perSpeed: 0.4, least: 0.4, most: 1.5 },
    bend: 0.7,
  },
} as const;

export interface StaggerMotion {
  readonly ankles: Readonly<Record<Side, Vec3>>;
  readonly lifted: Readonly<Record<Side, number>>;
  readonly tips: Vec3;
  readonly centre: Vec3;
}

interface Swayed {
  readonly atEase: number;
  readonly perSpeed: number;
  readonly least: number;
  readonly most: number;
}

const RIGHT: Vec3 = [1, 0, 0];
const STANDING = targetPose(0, 0);
const WEIGHT = massCentre(STANDING);
const LEG = LIMB.thigh + LIMB.shin;
const clamped = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const swayed = ({ atEase, perSpeed, least, most }: Swayed, speed: number): number => clamped(atEase + perSpeed * speed, least, most);

export function withinStride([x, y, z]: Vec3, side: Side): Vec3 {
  const { ahead, back, outward, inward } = STAGGERING.strides;
  const out = x * sideSign(side) - LIMB.hipHalfWidth;
  const far = Math.hypot(out / (out > 0 ? outward : inward), z / (z > 0 ? ahead : back));
  return far <= 1 ? [x, y, z] : [sideSign(side) * (LIMB.hipHalfWidth + out / far), y, z / far];
}

export function sunkToReach(ankles: StaggerMotion['ankles']): number {
  const hips = STANDING.hipR[1];
  const deepest = SIDES.map((side) => {
    const [x, y, z] = ankles[side];
    const across = Math.hypot(x - sideSign(side) * LIMB.hipHalfWidth, z);
    return hips - y - Math.sqrt(Math.max(0, (LEG * STAGGERING.legStretches) ** 2 - across ** 2));
  });
  return Math.max(STAGGERING.softKnees, ...deepest);
}

function footIn({ ankles, lifted }: StaggerMotion, side: Side): FootPlace {
  return { ankle: ankles[side], foot: rotateAround(footPlaceOf(REST_POSE, side).foot, RIGHT, STAGGERING.toesLift * lifted[side]) };
}

export function staggered(motion: StaggerMotion): BodyPose {
  const { tips: [aside, , ahead], centre } = motion;
  const { tips, arms, looksUp } = STAGGERING;
  const lean = clamped(ahead * (ahead > 0 ? tips.ahead : tips.back), -tips.most, tips.most);
  return arranged(STANDING, {
    feet: { L: footIn(motion, 'L'), R: footIn(motion, 'R') },
    lean,
    nod: -looksUp * lean,
    tilt: clamped(aside * tips.aside, -tips.most, tips.most),
    arms: (_, side) => swungArm(side, { swing: swayed(arms.ahead, Math.abs(ahead)), bend: arms.bend, aside: swayed(arms.out, Math.abs(aside) - sideSign(side) * aside / 2) }),
    centre: [centre[0], WEIGHT[1] + centre[1], centre[2]],
  });
}
