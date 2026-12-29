/** @central What the body does with itself in a jump: the knees fold and the arms swing back to gather, both throw it up, the legs draw up on the way and reach for the ground before it comes, and the knees take the fall. Standing it leaps from both feet, running from one with the other leg leading. `centre` is how far the weight stands above where it would be on straight legs; physics/leaping.ts moves it, and `leapt` arranges the body around it. */
import { arranged, armBonesOf, footPlaceOf, mixedArm, mixedFoot, turnedBoneToward, type ArmBones, type FootPlace } from '../body/arranged.ts';
import { LIMB, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { massCentre } from '../body/mass-centre.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, rotateAround, scale, type Vec3 } from '../math/vec3.ts';
import type { FootGround } from './gait.ts';

export type LeapStage = 'none' | 'gathering' | 'pushing' | 'flying' | 'landing';

export interface LeapMotion {
  readonly stage: LeapStage;
  readonly through: number;
  readonly since: number;
  readonly landsIn: number;
  readonly centre: number;
  readonly held: number;
  readonly lead: Side;
  readonly running: number;
}

export interface ArmSwing {
  readonly swing: number;
  readonly bend: number;
  readonly aside: number;
}

interface FlyingFoot {
  readonly ahead: number;
  readonly lift: number;
  readonly dips: number;
}

export const LEAPING = {
  fromOneFoot: { from: 1.4, full: 3.2 },
  fallsOver: 0.2,
  leansPerMetre: 1.5,
  flyingLean: 0.1,
  drawsUpIn: 0.24,
  pointsIn: 0.09,
  reachesFrom: 0.3,
  armsSettleIn: 0.4,
  arms: {
    hanging: { swing: 0, bend: 0.28, aside: 0.12 },
    drawnBack: { swing: -0.85, bend: 0.3, aside: 0.14 },
    thrownUp: { swing: 0.66, bend: 0.36, aside: 0.14 },
    aloft: { swing: 0.3, bend: 0.5, aside: 0.36 },
    balancing: { swing: 0.42, bend: 0.4, aside: 0.42 },
    absorbing: { swing: 0.12, bend: 0.5, aside: 0.24 },
    leading: { swing: -0.55, bend: 0.85, aside: 0.2 },
    trailing: { swing: 0.75, bend: 1, aside: 0.16 },
  },
  feet: {
    both: { ahead: 0.02, lift: 0.13, dips: 0.75 },
    leading: { ahead: 0.36, lift: 0.3, dips: 0.25 },
    trailing: { ahead: -0.42, lift: 0.26, dips: 0.95 },
    apart: 0.05,
  },
} as const;

const RIGHT: Vec3 = [1, 0, 0];
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
export const swungBetween = (from: ArmSwing, to: ArmSwing, share: number): ArmSwing => ({ swing: mixed(from.swing, to.swing, share), bend: mixed(from.bend, to.bend, share), aside: mixed(from.aside, to.aside, share) });
const eased = (share: number): number => smoothstep(0, 1, share);

export function swungArm(side: Side, { swing, bend, aside }: ArmSwing): ArmBones {
  const hanging = (angle: number): Vec3 => rotateAround(rotateAround([0, -1, 0], RIGHT, -angle), [0, 0, 1], sideSign(side) * aside);
  return { upperArm: scale(hanging(swing), LIMB.upperArm), forearm: scale(hanging(swing + bend), LIMB.forearm), hand: scale(hanging(swing + bend), LIMB.hand) };
}

function armSwingOf(motion: LeapMotion, side: Side): ArmSwing {
  const { hanging, drawnBack, thrownUp, aloft, balancing, absorbing, leading, trailing } = LEAPING.arms;
  const { stage, through, since, landsIn, running, lead } = motion;
  if (stage === 'gathering') return swungBetween(hanging, drawnBack, eased(through));
  if (stage === 'landing') return swungBetween(balancing, absorbing, eased(through));
  const stride = side === lead ? leading : trailing;
  const thrown = swungBetween(thrownUp, stride, running);
  if (stage === 'pushing') return swungBetween(drawnBack, thrown, eased(through));
  const onTheWay = swungBetween(thrown, swungBetween(aloft, stride, running * 0.8), smoothstep(0, LEAPING.armsSettleIn, since));
  return swungBetween(balancing, onTheWay, smoothstep(0, LEAPING.reachesFrom, landsIn));
}

function flyingFoot({ running, lead }: LeapMotion, side: Side): FlyingFoot {
  const { both, leading, trailing, apart } = LEAPING.feet;
  const stride = side === lead ? leading : trailing;
  const standing = both.ahead + (side === lead ? apart : -apart);
  return { ahead: mixed(standing, stride.ahead, running), lift: mixed(both.lift, stride.lift, running), dips: mixed(both.dips, stride.dips, running) };
}

export const drawnUp = ({ since, landsIn }: Pick<LeapMotion, 'since' | 'landsIn'>): number => smoothstep(0, LEAPING.drawsUpIn, since) * smoothstep(0, LEAPING.reachesFrom, landsIn);

function footInFlight(base: BodyPose, side: Side, motion: LeapMotion, ground: FootGround): FootPlace {
  const { ahead, lift, dips } = flyingFoot(motion, side);
  const standing = footPlaceOf(base, side);
  const drawn: FootPlace = { ankle: [standing.ankle[0], LIMB.ankleHeight + lift, ahead], foot: rotateAround(standing.foot, RIGHT, dips) };
  const place = mixedFoot(standing, drawn, drawnUp(motion));
  const pointed = turnedBoneToward(standing.foot, drawn.foot, smoothstep(0, LEAPING.pointsIn, motion.since) * smoothstep(0, LEAPING.reachesFrom, motion.landsIn));
  const floor = ground(sideSign(side), place.ankle[2]) + LIMB.ankleHeight;
  return { foot: pointed, ankle: [place.ankle[0], Math.max(place.ankle[1], floor), place.ankle[2]] };
}

export function leapt(base: BodyPose, motion: LeapMotion, ground: FootGround): BodyPose {
  if (motion.stage === 'none') return base;
  const foot = (side: Side): FootPlace => (motion.stage === 'flying' ? footInFlight(base, side, motion, ground) : footPlaceOf(base, side));
  const drawn = motion.stage === 'flying' ? drawnUp(motion) : 0;
  return arranged(base, {
    feet: { L: foot('L'), R: foot('R') },
    lean: LEAPING.leansPerMetre * Math.max(0, -motion.centre) + LEAPING.flyingLean * drawn,
    arms: (_, side) => mixedArm(armBonesOf(base, side), swungArm(side, armSwingOf(motion, side)), motion.held),
    centre: add(massCentre(base), [0, motion.centre, 0]),
  });
}
