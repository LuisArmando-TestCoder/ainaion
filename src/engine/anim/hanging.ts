/** @central The body on an edge. The hands stay where they took hold, the weight is where physics/hanging.ts says, and the arms are whatever joins the two: straight while it hangs, folding as it pulls, straight again when it presses down on the top. A hand that rests swings out and down and hangs loose, and the body comes under the other one. The legs hang, swing as the weight moves them and give a little against the wall, walk up it while the arms pull, then one foot after the other comes over the edge with its knee out to the side. */
import { arranged, armBonesOf, footPlaceOf, mixedArm, mixedFoot, type ArmBones, type FootPlace } from '../body/arranged.ts';
import { LIMB, REST_POSE, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { blendedPose } from '../body/pose-blend.ts';
import { massCentre } from '../body/mass-centre.ts';
import { solveTwoBone, type TwoBone } from '../body/two-bone.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { FootGround } from './gait.ts';
import { ARM_LIMITS, inComfort, sweptRound } from './reaching.ts';

export type HoldStage = 'hanging' | 'pulling' | 'pressing' | 'stepping' | 'standing';

export interface HangingBody {
  readonly under: Vec3;
  readonly legsUnder: number;
  readonly roll: number;
  readonly frees: Readonly<Record<Side, number>>;
  readonly arms: Readonly<Record<Side, Vec3>>;
  readonly legs: Readonly<Record<Side, Vec3>>;
}

export interface HoldMotion {
  readonly stage: HoldStage;
  readonly through: number;
  readonly held: number;
  readonly rim: Vec3;
  readonly grips: Readonly<Record<Side, Vec3>>;
  readonly lead: Side;
  readonly onTop: number;
  readonly body: HangingBody;
}

type AheadUp = readonly [ahead: number, up: number];

export const CLINGING = {
  hooked: { wrist: [-0.1, 0.01], tip: [0.12, 0.05] },
  pressed: { wrist: [0.05, 0.13], tip: [0.27, 0.03] },
  reachesFor: 0.26,
  reachesAhead: 0.1,
  elbows: { hanging: [0.3, 0, -1], hooked: [0.2, -1, -0.3], pressed: [1.2, -1, -1] },
  wristBends: 1.1,
  fingersAbove: 0.02,
  handsTurnBy: 0.45,
  handsLeaveFrom: 1.02,
  handsLeaveBy: 1.6,
  leans: { hanging: -0.05, pulling: 0.12, pressing: 1.09, stepping: 0.34, standing: 0 },
  kneesOpen: { hanging: 0.35, pulling: 0.84, pressing: 0.64, stepping: 0.41, standing: 0.79 },
  kneesUp: 0.27,
  setBy: 0.72,
  feet: {
    dangles: { below: 0.86, dips: 1, wide: 0.09 },
    wallAt: -0.29,
    lead: { pulled: -0.95, pressed: -0.5 },
    rear: { pulled: -1.22, pressed: -0.5, stepped: -0.23 },
    overTheRim: [-0.6, 0.1],
    outward: 0.18,
    levelBy: 0.99,
    dips: { pulled: 0.1, pressed: -0.03, stepped: 0.21 },
    rearFollows: [0.11, 0.9],
  },
  letsGo: { sweeps: [0.5, 0, 0.5], hangs: 0.96, leavesBy: 0.35, elbow: [0.8, -0.3, -0.5] },
  standsFrom: 0.54,
} as const;

const DEGREE = Math.PI / 180;
const RIGHT: Vec3 = [1, 0, 0];
const ORDER: readonly HoldStage[] = ['hanging', 'pulling', 'pressing', 'stepping', 'standing'];
const isFrom = (motion: HoldMotion, stage: HoldStage): boolean => ORDER.indexOf(motion.stage) >= ORDER.indexOf(stage);
const eased = (share: number): number => smoothstep(0, 1, share);
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;

function leanOf({ stage, through }: HoldMotion): number {
  const before = ORDER[Math.max(0, ORDER.indexOf(stage) - 1)]!;
  return stage === 'hanging' ? CLINGING.leans.hanging : mixed(CLINGING.leans[before], CLINGING.leans[stage], eased(through));
}

function kneesOpenIn({ stage, through }: HoldMotion): number {
  const before = ORDER[Math.max(0, ORDER.indexOf(stage) - 1)]!;
  return mixed(CLINGING.kneesOpen[before], CLINGING.kneesOpen[stage], stage === 'hanging' ? 1 : eased(through));
}

const outward = (out: number, [x, y, z]: Vec3): Vec3 => [out * x, y, z];
const from = ([x, y, z]: Vec3, [ahead, up]: AheadUp): Vec3 => [x, y + up, z + ahead];

function asFarAsTheWristBends(forearm: Vec3, hand: Vec3): Vec3 {
  const bend = Math.acos(Math.max(-1, Math.min(1, dot(forearm, hand))));
  const aside = tangentPart(hand, forearm);
  if (bend <= CLINGING.wristBends || length(aside) === 0) return hand;
  return add(scale(forearm, Math.cos(CLINGING.wristBends)), scale(normalize(aside), Math.sin(CLINGING.wristBends)));
}

function armOnTheEdge(motion: HoldMotion, base: BodyPose, pose: BodyPose, side: Side): ArmBones {
  const { hooked, pressed, handsTurnBy, handsLeaveFrom, handsLeaveBy } = CLINGING;
  const turned = isFrom(motion, 'stepping') ? 1 : motion.stage === 'pressing' ? smoothstep(0, handsTurnBy, motion.through) : 0;
  const grip = motion.grips[side];
  const reached = smoothstep(0, CLINGING.reachesFor, motion.held);
  const swing: Vec3 = [0, 0, CLINGING.reachesAhead * Math.sin(Math.PI * reached)];
  const wrist = add(mix(base[`wrist${side}`], mix(from(grip, hooked.wrist), from(grip, pressed.wrist), turned), reached), swing);
  const tip = add(mix(base[`hand${side}`], mix(from(grip, hooked.tip), from(grip, pressed.tip), turned), reached), swing);
  const shoulder = pose[`shoulder${side}`];
  const out = sideSign(side);
  const pole = outward(out, mix(CLINGING.elbows.hanging, mix(CLINGING.elbows.hooked, CLINGING.elbows.pressed, turned), reached));
  const armTo = (goal: Vec3): ArmBones => {
    const arm = solveTwoBone(shoulder, goal, LIMB.upperArm, LIMB.forearm, pole);
    const forearm = sub(arm.end, arm.middle);
    return { upperArm: sub(arm.middle, shoulder), forearm, hand: scale(asFarAsTheWristBends(normalize(forearm), normalize(sub(tip, arm.end))), LIMB.hand) };
  };
  const flat = armTo(wrist);
  const sunk = grip[1] + CLINGING.fingersAbove - [shoulder, flat.upperArm, flat.forearm, flat.hand].reduce(add)[1];
  const holding = turned > 0 && sunk > 0 ? armTo(add(wrist, [0, sunk * turned, 0])) : flat;
  const risen = motion.stage === 'standing' ? 1 + motion.through : motion.stage === 'stepping' ? motion.through : 0;
  return mixedArm(holding, armBonesOf(base, side), smoothstep(handsLeaveFrom, handsLeaveBy, risen));
}

function armLettingGo({ body }: HoldMotion, pose: BodyPose, side: Side, holding: ArmBones): ArmBones {
  const share = eased(body.frees[side]);
  if (share === 0) return holding;
  const { sweeps, hangs, leavesBy, elbow } = CLINGING.letsGo;
  const shoulder = pose[`shoulder${side}`];
  const held = add(shoulder, add(holding.upperArm, holding.forearm));
  const hung = add(shoulder, scale(body.arms[side], (LIMB.upperArm + LIMB.forearm) * hangs));
  const wrist = sweptRound(shoulder, held, hung, outward(sideSign(side), sweeps), share);
  const handFrom = (bent: TwoBone): Vec3 => add(bent.end, scale(normalize(sub(bent.end, bent.middle)), LIMB.hand));
  const arm = inComfort(shoulder, wrist, [LIMB.upperArm, LIMB.forearm], outward(sideSign(side), elbow), ARM_LIMITS[side], (bent) => ({ ...pose, [`elbow${side}`]: bent.middle, [`wrist${side}`]: bent.end, [`hand${side}`]: handFrom(bent) }));
  const free: ArmBones = { upperArm: sub(arm.middle, shoulder), forearm: sub(arm.end, arm.middle), hand: sub(handFrom(arm), arm.end) };
  return mixedArm(holding, free, smoothstep(0, leavesBy, share));
}

function overTheRim(start: FootPlace, end: FootPlace, corner: Vec3, share: number): FootPlace {
  const ankle = mix(mix(start.ankle, corner, share), mix(corner, end.ankle, share), share);
  return { ankle, foot: mixedFoot(start, end, smoothstep(0, CLINGING.feet.levelBy, share)).foot };
}

function footOf(motion: HoldMotion, base: BodyPose, centre: Vec3, side: Side, ground: FootGround): FootPlace {
  const { dangles, wallAt, lead, rear, overTheRim: over, outward, rearFollows, dips } = CLINGING.feet;
  const { rim, stage, through } = motion;
  const isLead = side === motion.lead;
  const x = sideSign(side) * dangles.wide;
  const standing = footPlaceOf(base, side);
  const pointed = rotateAround(footPlaceOf(REST_POSE, side).foot, RIGHT, dangles.dips);
  const onTop: FootPlace = { ankle: add(standing.ankle, [0, rim[1], rim[2] + motion.onTop]), foot: standing.foot };
  const onWall = (up: number, dip: number): FootPlace => ({ ankle: [x, rim[1] + up, rim[2] + wallAt], foot: rotateAround(footPlaceOf(REST_POSE, side).foot, RIGHT, dip) });
  const lifted = (ankle: Vec3): Vec3 => [ankle[0], Math.max(ankle[1], ground(sideSign(side), Math.min(ankle[2], rim[2] + wallAt)) + LIMB.ankleHeight), ankle[2]];
  const [swingsAside, hangsDown, swingsAhead] = scale(motion.body.legs[side], dangles.below);
  const loose: FootPlace = { ankle: [x + motion.body.legsUnder + swingsAside, centre[1] + hangsDown + (isLead ? 0.04 : 0), Math.min(centre[2] + swingsAhead, rim[2] + wallAt)], foot: pointed };
  const own = isLead ? lead : rear;
  const pulled = onWall(own.pulled, dips.pulled);
  const pressedUp = onWall(own.pressed, dips.pressed);
  const corner = add(rim, [x + sideSign(side) * outward, over[1], over[0]]);
  const place = ((): FootPlace => {
    if (stage === 'hanging') return loose;
    if (stage === 'pulling') return mixedFoot(loose, pulled, eased(through));
    if (stage === 'pressing') return mixedFoot(pulled, pressedUp, eased(through));
    if (isLead) return stage === 'stepping' ? overTheRim(pressedUp, onTop, corner, eased(Math.min(1, through / CLINGING.setBy))) : onTop;
    const stepped = onWall(rear.stepped, dips.stepped);
    return stage === 'stepping' ? mixedFoot(pressedUp, stepped, eased(through)) : overTheRim(stepped, onTop, corner, smoothstep(rearFollows[0], rearFollows[1], through));
  })();
  return place.ankle[2] < rim[2] ? { ...place, ankle: lifted(place.ankle) } : place;
}

export function clinging(base: BodyPose, motion: HoldMotion, ground: FootGround): BodyPose {
  const centre: Vec3 = add(massCentre(base), motion.body.under);
  const opens = kneesOpenIn(motion);
  const shaped = arranged(REST_POSE, {
    feet: { L: footOf(motion, base, centre, 'L', ground), R: footOf(motion, base, centre, 'R', ground) },
    lean: leanOf(motion),
    tilt: -motion.body.roll * DEGREE,
    arms: (pose, side) => armLettingGo(motion, pose, side, armOnTheEdge(motion, base, pose, side)),
    knees: (side) => normalize([sideSign(side) * opens, CLINGING.kneesUp, 1 - opens]),
    centre,
  });
  return motion.stage === 'standing' ? blendedPose(shaped, base, smoothstep(CLINGING.standsFrom, 1, motion.through)) : shaped;
}
