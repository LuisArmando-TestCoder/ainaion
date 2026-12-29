/** @central Every way the being comes down from a height, and what the body does in each. LANDINGS holds one entry per landing: `reaching` is how the body meets the ground, `landed` how it stands or kneels once the fall is taken, `tucked` how it folds while it rolls. A landing is written for the leading side and mirrored for the other. Nothing here knows about speed; physics/landing.ts chooses the landing and moves `AlightMotion`, and `alighted` arranges the body around its weight, plants the hands that carry it and lets the springs of trunk and neck give on top. */
import { arranged, armBonesOf, footPlaceOf, mixedArm, mixedFoot, type ArmBones, type FootPlace } from '../body/arranged.ts';
import { CONTACT_RADIUS, JOINTS, LIMB, REST_POSE, SIDES, sideSign, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { blendedHand, HAND_SHAPES, type HandsPose, type HandShape } from '../body/hands.ts';
import { enforceLimits, type MutablePose } from '../body/joint-limits.ts';
import { massCentre } from '../body/mass-centre.ts';
import { blendedPose, withWristMoved } from '../body/pose-blend.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { cushioned } from '../math/cushion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { GAIT, targetPose, type FootGround } from './gait.ts';
import type { JointSprings } from './joint-springs.ts';
import { swungArm } from './leaping.ts';

interface Footing {
  readonly aside: number;
  readonly ahead: number;
  readonly lifts: number;
  readonly dips: number;
  readonly knee: Vec3;
}

interface Swung {
  readonly swing: number;
  readonly bend: number;
  readonly aside: number;
}

interface Planted {
  readonly plants: readonly [aside: number, ahead: number];
}

export interface Form {
  readonly ahead: number;
  readonly lean: number;
  readonly twist: number;
  readonly tilt: number;
  readonly nod: number;
  readonly feet: { readonly lead: Footing; readonly other: Footing };
  readonly arms: { readonly lead: Swung | Planted; readonly other: Swung | Planted };
}

export interface LandingShape {
  readonly sinks: number;
  readonly arrivesPitched: number;
  readonly liesAlong: number;
  readonly hand: HandShape;
  readonly reaching: Form;
  readonly landed: Form;
  readonly tucked?: Form;
  readonly looksUp: number;
}

export const ALIGHTING = {
  wristOver: 0.115,
  fingertipsOver: 0.03,
  straightestArm: 0.985,
  trunkGives: { degrees: 14, cushion: 10 },
  neckGives: { degrees: 18, cushion: 12 },
  rollsAcross: 0.42,
  steps: { first: [0.08, 0.62], second: [0.4, 0.95], liftPerMetre: 0.22 },
  armsLeaveBy: 0.6,
  foldsBy: 0.15,
  armsClearBy: 0.09,
  slopeOver: 0.3,
  steepest: 0.6,
  unfoldsFrom: 0.65,
} as const;

const AHEAD: Vec3 = [0, 0.1, 1];
const flat = (aside: number, ahead: number, knee: Vec3 = AHEAD): Footing => ({ aside, ahead, lifts: 0, dips: 0, knee });
const onToes = (aside: number, ahead: number, dips: number, knee: Vec3 = AHEAD, lifts = 0): Footing => ({ aside, ahead, lifts, dips, knee });
const swung = (swing: number, bend: number, aside: number): Swung => ({ swing, bend, aside });
const planted = (aside: number, ahead: number): Planted => ({ plants: [aside, ahead] });
const both = <T>(each: T): { readonly lead: T; readonly other: T } => ({ lead: each, other: each });

const UPRIGHT_FORM: Form = { ahead: 0, lean: 0.08, twist: 0, tilt: 0, nod: 0.2, feet: both(flat(0.13, 0.03)), arms: both(swung(0.42, 0.4, 0.5)) };
const FOLDED: Form = { ahead: 0.05, lean: 1.45, twist: 0, tilt: 0, nod: 0.75, feet: both(onToes(0.1, 0.02, 0.35, AHEAD, 0.2)), arms: both(swung(0.3, 2, 0.15)) };
const CROUCHED: Form = { ahead: 0.05, lean: 0.95, twist: 0, tilt: 0, nod: 0.3, feet: both(flat(0.13, 0.01)), arms: both(swung(0.6, 1.5, 0.2)) };

export const LANDINGS = {
  threePoint: {
    sinks: 0.476,
    arrivesPitched: 0,
    liesAlong: 0.4,
    hand: HAND_SHAPES.fist,
    reaching: { ...UPRIGHT_FORM, feet: { lead: flat(0.16, 0.12), other: onToes(0.12, -0.2, 0.7, AHEAD, 0.08) }, arms: { lead: swung(1.5, 0.9, 0.35), other: swung(-0.5, 0.5, 0.9) } },
    landed: { ahead: 0.26, lean: 1.23, twist: -0.53, tilt: -0.1, nod: 0.25, feet: { lead: flat(0.16, 0.25), other: onToes(0.06, -0.26, 0.6, [0.06, -0.53, 0.76]) }, arms: { lead: swung(-1.75, 0.12, 0.6), other: planted(0.19, 0.25) } },
    looksUp: 0.75,
  },
  superman: {
    sinks: 0.03,
    arrivesPitched: 0,
    liesAlong: 0,
    hand: HAND_SHAPES.fist,
    reaching: { ...UPRIGHT_FORM, lean: -0.1, nod: 0.3, feet: { lead: flat(0.1, 0.03), other: onToes(0.09, 0.02, 0.8, AHEAD, 0.12) }, arms: both(swung(-0.12, 0.12, 0.32)) },
    landed: { ahead: 0, lean: -0.07, twist: 0, tilt: 0, nod: 0.1, feet: both(flat(0.13, 0.03)), arms: both(swung(-0.12, 0.3, 0.3)) },
    looksUp: 0.1,
  },
  slam: {
    sinks: 0.54,
    arrivesPitched: 0,
    liesAlong: 0.4,
    hand: HAND_SHAPES.fist,
    reaching: { ...UPRIGHT_FORM, lean: -0.15, nod: 0.35, feet: both(flat(0.2, 0.05)), arms: both(swung(2.75, 0.5, 0.1)) },
    landed: { ahead: 0.4, lean: 1.4, twist: 0, tilt: 0, nod: -0.05, feet: both(onToes(0.3, -0.06, 0.3, [0.8, 0, 1])), arms: both(planted(0.2, 0.42)) },
    looksUp: 0.65,
  },
  spider: {
    sinks: 0.443,
    arrivesPitched: 0,
    liesAlong: 0.4,
    hand: HAND_SHAPES.leaning,
    reaching: { ...UPRIGHT_FORM, feet: { lead: flat(0.16, 0.08), other: flat(0.42, 0) }, arms: { lead: swung(0.9, 0.6, 0.6), other: swung(0.3, 0.5, 1.3) } },
    landed: { ahead: 0.21, lean: 1.57, twist: 0.68, tilt: -0.02, nod: -0.3, feet: { lead: onToes(0.29, -0.16, 0.54, [0.56, -0.2, 0.49]), other: flat(0.41, 0.68, [-0.4, 0.94, 0.23]) }, arms: { lead: planted(0.15, 0.12), other: swung(-0.7, 0.35, 1.25) } },
    looksUp: 0.35,
  },
  precision: {
    sinks: 0.405,
    arrivesPitched: 0,
    liesAlong: 0,
    hand: HAND_SHAPES.easy,
    reaching: { ...UPRIGHT_FORM, feet: both(onToes(0.1, 0.12, 0.2)), arms: both(swung(1.2, 0.3, 0.35)) },
    landed: { ahead: 0.05, lean: 0.9, twist: 0, tilt: 0, nod: -0.25, feet: both(onToes(0.14, -0.01, 0.13)), arms: both(swung(1.35, 0.25, 0.25)) },
    looksUp: 0,
  },
  tap: {
    sinks: 0.558,
    arrivesPitched: 0,
    liesAlong: 0.4,
    hand: HAND_SHAPES.leaning,
    reaching: { ...UPRIGHT_FORM, feet: both(flat(0.15, 0.1)), arms: both(swung(1, 0.5, 0.3)) },
    landed: { ahead: 0.4, lean: 1.4, twist: 0, tilt: 0, nod: -0.4, feet: both(onToes(0.22, -0.06, 0.38, [0.48, 0, 1])), arms: both(planted(0.17, 0.39)) },
    looksUp: 0,
  },
  skid: {
    sinks: 0.42,
    arrivesPitched: 0,
    liesAlong: 0.4,
    hand: HAND_SHAPES.leaning,
    reaching: { ...UPRIGHT_FORM, lean: -0.05, feet: { lead: flat(0.14, 0.3), other: onToes(0.12, -0.1, 0.4, AHEAD, 0.05) }, arms: { lead: swung(1, 0.4, 0.6), other: swung(-0.5, 0.4, 0.9) } },
    landed: { ahead: 0.06, lean: 1.49, twist: -0.8, tilt: -0.05, nod: -0.35, feet: { lead: flat(0.1, 0.41, [0, 1, 1.3]), other: onToes(0.21, -0.17, 0.48, [0.57, 0.1, 0.8]) }, arms: { lead: swung(0.7, 0.4, 1), other: planted(0.12, -0.13) } },
    looksUp: 0,
  },
  roll: {
    sinks: 0.38,
    arrivesPitched: 0,
    liesAlong: 0,
    hand: HAND_SHAPES.easy,
    reaching: { ...UPRIGHT_FORM, lean: 0.45, feet: both(flat(0.12, 0.14)), arms: both(swung(0.8, 1.5, 0.2)) },
    landed: CROUCHED,
    tucked: FOLDED,
    looksUp: 0,
  },
  diveRoll: {
    sinks: 0.38,
    arrivesPitched: 2.3,
    liesAlong: 0,
    hand: HAND_SHAPES.open,
    reaching: { ...UPRIGHT_FORM, lean: 0.1, nod: 0.2, feet: both(onToes(0.1, -0.05, 0.9)), arms: both(swung(2.75, 0.15, 0.12)) },
    landed: CROUCHED,
    tucked: FOLDED,
    looksUp: 0,
  },
} as const satisfies Record<string, LandingShape>;

export type LandingKind = keyof typeof LANDINGS;
export const LANDING_KINDS = Object.keys(LANDINGS) as readonly LandingKind[];
export const shapeOf = (kind: LandingKind): LandingShape => LANDINGS[kind];

export interface AlightMotion {
  readonly kind: LandingKind;
  readonly lead: Side;
  readonly formed: number;
  readonly arrived: number;
  readonly risen: number;
  readonly looksUp: number;
  readonly centre: number;
  readonly turned: number;
  readonly isDown: boolean;
}

const FULL_TURN = 2 * Math.PI;
const STANDING = targetPose(0, 0);
const WEIGHT_STANDING = massCentre(STANDING);
const ROLLS_OVER = JOINTS.filter((joint) => !/^(elbow|wrist|hand)/.test(joint));
const RIGHT: Vec3 = [1, 0, 0];
const DEGREE = Math.PI / 180;
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const heightUnder = (ground: FootGround, x: number, z: number): number => ground(x / LIMB.hipHalfWidth, z);

function footIn({ feet }: Form, side: Side, lead: Side, ground: FootGround): FootPlace {
  const { aside, ahead, lifts, dips } = side === lead ? feet.lead : feet.other;
  const x = sideSign(side) * aside;
  const foot = rotateAround(footPlaceOf(REST_POSE, side).foot, RIGHT, dips);
  const heel = Math.max(heightUnder(ground, x, ahead) + LIMB.ankleHeight, heightUnder(ground, x + foot[0], ahead + foot[2]) + GAIT.toeClearance - foot[1]);
  return { ankle: [x, heel + lifts, ahead], foot };
}

function plantedArm(pose: BodyPose, side: Side, [aside, ahead]: Planted['plants'], ground: FootGround): ArmBones {
  const { wristOver, fingertipsOver, straightestArm } = ALIGHTING;
  const x = sideSign(side) * aside;
  const shoulder = pose[`shoulder${side}`];
  const wrist: Vec3 = [x, heightUnder(ground, x, ahead) + wristOver, ahead];
  const arm = solveTwoBone(shoulder, wrist, LIMB.upperArm * straightestArm, LIMB.forearm * straightestArm, [sideSign(side), 0.3, -0.6]);
  const [upperArm, forearm] = [scale(sub(arm.middle, shoulder), 1 / straightestArm), scale(sub(arm.end, arm.middle), 1 / straightestArm)];
  const drop = Math.max(-1, Math.min(0, (fingertipsOver - wristOver) / LIMB.hand));
  const level = normalize([forearm[0], 0, Math.max(Math.abs(forearm[2]), LIMB.forearm / 4)]);
  return { upperArm, forearm, hand: scale(add(scale(level, Math.sqrt(1 - drop * drop)), [0, drop, 0]), LIMB.hand) };
}

function armIn({ arms }: Form, pose: BodyPose, side: Side, lead: Side, ground: FootGround): ArmBones {
  const own = side === lead ? arms.lead : arms.other;
  return 'plants' in own ? plantedArm(pose, side, own.plants, ground) : swungArm(side, own);
}

interface Posed {
  readonly feet: Readonly<Record<Side, FootPlace>>;
  readonly knees: Readonly<Record<Side, Vec3>>;
  readonly arms: (pose: BodyPose, side: Side) => ArmBones;
  readonly trunk: Pick<Form, 'ahead' | 'lean' | 'twist' | 'tilt' | 'nod'>;
}

const eachSide = <T>(make: (side: Side) => T): Readonly<Record<Side, T>> => ({ L: make('L'), R: make('R') });

function posedIn(form: Form, lead: Side, ground: FootGround): Posed {
  const mirrored = sideSign(lead);
  return {
    feet: eachSide((side) => footIn(form, side, lead, ground)),
    knees: eachSide((side) => {
      const [x, y, z] = (side === lead ? form.feet.lead : form.feet.other).knee;
      return [sideSign(side) * x, y, z];
    }),
    arms: (pose, side) => armIn(form, pose, side, lead, ground),
    trunk: { ahead: form.ahead, lean: form.lean, nod: form.nod, twist: form.twist * mirrored, tilt: form.tilt * mirrored },
  };
}

function between(from: Posed, to: Posed, share: number): Posed {
  if (share <= 0) return from;
  if (share >= 1) return to;
  const trunk = (part: keyof Posed['trunk']): number => mixed(from.trunk[part], to.trunk[part], share);
  return {
    feet: eachSide((side) => mixedFoot(from.feet[side], to.feet[side], share)),
    knees: eachSide((side) => mix(from.knees[side], to.knees[side], share)),
    arms: (pose, side) => mixedArm(from.arms(pose, side), to.arms(pose, side), share),
    trunk: { ahead: trunk('ahead'), lean: trunk('lean'), nod: trunk('nod'), twist: trunk('twist'), tilt: trunk('tilt') },
  };
}

const foldedAt = (share: number): number => smoothstep(0, ALIGHTING.foldsBy, share) * (1 - smoothstep(ALIGHTING.unfoldsFrom, 1, share));

function takenBy({ kind, lead, arrived, turned }: AlightMotion, ground: FootGround): Posed {
  const { reaching, landed, tucked }: LandingShape = LANDINGS[kind];
  const down = posedIn(landed, lead, ground);
  const folds = tucked ? between(down, posedIn(tucked, lead, ground), foldedAt(turned / FULL_TURN)) : down;
  return between(posedIn(reaching, lead, ground), folds, arrived);
}

function steppedHome(from: FootPlace, home: FootPlace, risen: number, isFirst: boolean): FootPlace {
  const { first, second, liftPerMetre } = ALIGHTING.steps;
  const [starts, ends] = isFirst ? first : second;
  const share = smoothstep(starts, ends, risen);
  const lift = liftPerMetre * Math.hypot(home.ankle[0] - from.ankle[0], home.ankle[2] - from.ankle[2]) * Math.sin(Math.PI * share);
  const place = mixedFoot(from, home, share);
  return { ...place, ankle: add(place.ankle, [0, lift, 0]) };
}

const givenBy = (value: number, { degrees, cushion }: { readonly degrees: number; readonly cushion: number }): number => cushioned(value, degrees, cushion) * DEGREE;

function restingOn(pose: BodyPose, ground: FootGround, joints: readonly Joint[], furthestUp: number): BodyPose {
  const lowest = Math.min(furthestUp, ...joints.map((joint) => clearanceOf(pose, joint, ground)));
  return lowest === 0 ? pose : (Object.fromEntries(JOINTS.map((joint) => [joint, sub(pose[joint], [0, lowest, 0])])) as BodyPose);
}

const clearanceOf = (pose: BodyPose, joint: Joint, ground: FootGround): number => pose[joint][1] - CONTACT_RADIUS[joint] - heightUnder(ground, pose[joint][0], pose[joint][2]);

function withHandStraight(pose: BodyPose, side: Side): BodyPose {
  const [elbow, wrist] = [pose[`elbow${side}`], pose[`wrist${side}`]];
  return { ...pose, [`hand${side}`]: add(wrist, scale(normalize(sub(wrist, elbow)), LIMB.hand)) };
}

function withArmsClear(pose: BodyPose, ground: FootGround): BodyPose {
  const cleared = SIDES.reduce((moved, side) => {
    const straight = withHandStraight(moved, side);
    const lowest = Math.min(clearanceOf(straight, `wrist${side}`, ground), clearanceOf(straight, `hand${side}`, ground));
    return lowest >= ALIGHTING.armsClearBy ? straight : withHandStraight(withWristMoved(straight, side, [0, ALIGHTING.armsClearBy - lowest, 0]), side);
  }, pose);
  const jointed: MutablePose = { ...cleared };
  enforceLimits(jointed);
  return jointed;
}

function rolledOver(pose: BodyPose, { turned, lead, isDown }: AlightMotion, ground: FootGround): BodyPose {
  const across = ALIGHTING.rollsAcross * Math.sin(turned / 2) * sideSign(lead);
  const axis = normalize([Math.cos(across), 0, Math.sin(across)]);
  const middle = massCentre(pose);
  const spun = Object.fromEntries(JOINTS.map((joint) => [joint, add(middle, rotateAround(sub(pose[joint], middle), axis, turned))])) as BodyPose;
  return isDown ? withArmsClear(restingOn(spun, ground, ROLLS_OVER, Infinity), ground) : spun;
}

interface Slant {
  readonly aside: number;
  readonly ahead: number;
}

function slantOf(ground: FootGround, share: number): Slant {
  const { slopeOver, steepest } = ALIGHTING;
  const grade = (rise: number): number => (share * Math.max(-steepest, Math.min(steepest, rise / (2 * slopeOver)))) || 0;
  return {
    aside: grade(heightUnder(ground, slopeOver, 0) - heightUnder(ground, -slopeOver, 0)),
    ahead: grade(heightUnder(ground, 0, slopeOver) - heightUnder(ground, 0, -slopeOver)),
  };
}

const levelled = (ground: FootGround, { aside, ahead }: Slant): FootGround => (side, forward) => ground(side, forward) - aside * side * LIMB.hipHalfWidth - ahead * forward;

function slanted(pose: BodyPose, { aside, ahead }: Slant): BodyPose {
  const steepness = Math.hypot(aside, ahead);
  if (steepness === 0) return pose;
  const axis: Vec3 = [-ahead / steepness, 0, aside / steepness];
  return Object.fromEntries(JOINTS.map((joint) => [joint, rotateAround(pose[joint], axis, Math.atan(steepness))])) as BodyPose;
}

export function alighted(base: BodyPose, motion: AlightMotion, ground: FootGround, springs: JointSprings): BodyPose {
  const { kind, lead, formed, arrived, risen, looksUp, centre, isDown } = motion;
  const kept = formed * (1 - smoothstep(0, 1, risen));
  const armsKept = formed * (1 - smoothstep(0, ALIGHTING.armsLeaveBy, risen));
  const slant = slantOf(ground, shapeOf(kind).liesAlong * arrived * kept);
  const under = levelled(ground, slant);
  const taken = takenBy(motion, under);
  const { trunk } = taken;
  const [trunkGives, neckGives] = [givenBy(springs.bent.spine.value[0], ALIGHTING.trunkGives), givenBy(springs.bent.neck.value[0], ALIGHTING.neckGives)];
  const foot = (side: Side): FootPlace => mixedFoot(footPlaceOf(base, side), steppedHome(taken.feet[side], footPlaceOf(base, side), risen, side !== lead), formed);
  const pose = arranged(blendedPose(base, STANDING, kept), {
    feet: eachSide(foot),
    lean: kept * trunk.lean + trunkGives,
    twist: kept * trunk.twist,
    tilt: kept * trunk.tilt,
    nod: kept * (trunk.nod - looksUp) + neckGives,
    arms: (shaped, side) => mixedArm(armBonesOf(base, side), taken.arms(shaped, side), armsKept),
    knees: (side) => mix([0, 0.12, 1], taken.knees[side], kept),
    centre: add(mix(sub(massCentre(base), [0, isDown ? 0 : centre, 0]), WEIGHT_STANDING, kept), [0, centre, kept * trunk.ahead]),
  });
  if (motion.turned > 0 && motion.turned < FULL_TURN) return rolledOver(pose, motion, ground);
  return isDown ? restingOn(slanted(pose, slant), ground, JOINTS, 0) : pose;
}

export function handsAlighting({ kind, lead, formed, arrived, risen }: AlightMotion, others: HandsPose, up: Vec3): HandsPose {
  const share = formed * (1 - smoothstep(0, ALIGHTING.armsLeaveBy, risen));
  if (share === 0) return others;
  const { hand, landed } = shapeOf(kind);
  return eachSide((side) => {
    const carries = 'plants' in (side === lead ? landed.arms.lead : landed.arms.other);
    return blendedHand(others[side], { shape: hand, palm: scale(up, -1), held: carries ? arrived : 0 }, share);
  });
}
