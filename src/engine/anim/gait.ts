import { LIMB, PARENT, REST_POSE, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { ANKLES, enforceLimits, hingeBend, type MutablePose } from '../body/joint-limits.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { add, length, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { clipBodyAt } from './clip-body.ts';
import { clipSwingAt } from './clip-legs.ts';
import { clipArmDirection, towardClip, type ArmBone } from './clip-arms.ts';
import { idleMotion, type IdleMotion } from './idle.ts';

export type FootGround = (side: number, forward: number) => number;

export const FLAT_GROUND: FootGround = () => 0;
export const STANCE_FRACTION = 0.6;
export const MAX_FOOT_RISE = 0.55;
export const MAX_FOOT_DROP = 0.4;

export const GAIT = {
  armsFromTheClips: 0,
  bodyFromTheClips: 1,
  legsFromTheClips: 1,
  footLift: 0.12,
  uphillLift: 1.5,
  lean: 0.02,
  walkLean: 0.05,
  reachAhead: 0.35,
  strideBase: 0.53,
  stridePerSpeed: 0.355,
  backwardStride: 0.8,
  backwardReachAhead: 0.4,
  maxHeelOff: 0.7,
  heelOffPhase: 0.25,
  heelSettlesBy: 0.45,
  swingKeepsGroundSpeed: 1,
  slopeLean: 0.55,
  uprightLean: 0.1,
  slopeStride: 0.35,
  steepDownhillStride: { from: 0.7, full: 1, shortens: 0.3 },
  slopeProbe: 0.35,
  kneeSoftening: 0.025,
  bob: 0.025,
  sway: 0.022,
  yaw: 0.08,
  roll: 0.035,
  chestCounterYaw: 0.6,
  headSteadiness: 0.6,
  armSwing: 0.42,
  runArmSwing: 0.5,
  runElbowBend: 1.1,
  runLean: 0.16,
  runLift: 1.2,
  runBob: 1,
  runStance: 0.4,
  fastestWalk: 1.5,
  fullRun: 3.2,
  dashFrom: 2.4,
  dashFull: 4,
  dashLean: 0.42,
  dashArmSweep: 1.2,
  dashArmStillness: 0.85,
  dashElbowBend: 0.12,
  dashCrouch: 0.04,
  dashStride: 0.15,
  dashBobCalm: 0.6,
  elbowSwingBend: 0.35,
  toeOff: 0.7,
  heelStrike: 0.22,
  toeClearance: 0.03,
  steepestFoot: 0.5,
  press: 0.012,
  weightSettles: 0.08,
  swingRisesEarly: 2,
  dashOnToes: 0.3,
} as const;

const RIGHT: Vec3 = [1, 0, 0];
const UP: Vec3 = [0, 1, 0];
const FORWARD: Vec3 = [0, 0, 1];
export interface Carriage {
  readonly turned: number;
  readonly sunk: number;
  readonly wide: number;
  readonly stoop: number;
  readonly aslant: number;
  readonly upright: number;
}

export const SQUARE_ON: Carriage = { turned: 0, sunk: 0, wide: 0, stoop: 0, aslant: 0, upright: 0 };

export const leanOnSlope = (slope: number, { stoop, upright }: Carriage): number => (GAIT.slopeLean + (GAIT.uprightLean - GAIT.slopeLean) * upright) * Math.atan(slope) + stoop;

const LEG = LIMB.thigh + LIMB.shin;
const REST_FOOT = sub(REST_POSE.toeR, REST_POSE.ankleR);
const REST_FOOT_PITCH = Math.atan2(REST_FOOT[1], REST_FOOT[2]);
const REST_FOOT_LENGTH = Math.hypot(REST_FOOT[1], REST_FOOT[2]);
const REST_HIP_Y = REST_POSE.hipR[1];
const REST_MID_HIP: Vec3 = [0, REST_HIP_Y, 0];

export function strideLength(speed: number): number {
  const shortening = speed < 0 ? GAIT.backwardStride : 1;
  return LEG * (GAIT.strideBase + GAIT.stridePerSpeed * Math.min(Math.abs(speed), 1.5)) * shortening * (1 + GAIT.dashStride * dashEffort(speed));
}

const FULL_GAIT_SPEED = 0.4;

export function gaitWeight(speed: number): number {
  return Math.min(Math.abs(speed) / FULL_GAIT_SPEED, 1);
}

export function runEffort(speed: number): number {
  return smooth((Math.abs(speed) - GAIT.fastestWalk) / (GAIT.fullRun - GAIT.fastestWalk));
}

export function dashEffort(speed: number): number {
  return speed <= 0 ? 0 : smooth((speed - GAIT.dashFrom) / (GAIT.dashFull - GAIT.dashFrom));
}

export function stanceFractionAt(speed: number): number {
  return STANCE_FRACTION + (GAIT.runStance - STANCE_FRACTION) * runEffort(speed);
}

export function walkingPhase(legPhase: number, speed: number): number {
  const s = fraction(legPhase);
  const stance = stanceFractionAt(speed);
  return s < stance ? (s / stance) * STANCE_FRACTION : STANCE_FRACTION + ((s - stance) / (1 - stance)) * (1 - STANCE_FRACTION);
}

export function strideOnSlope(speed: number, slope: number): number {
  const { from, full, shortens } = GAIT.steepDownhillStride;
  return strideLength(speed) * (1 - GAIT.slopeStride * Math.min(Math.abs(slope), 1) - shortens * smoothstep(from, full, -slope));
}

export function phaseRate(speed: number, slope = 0): number {
  return (stanceFractionAt(speed) * Math.abs(speed)) / strideOnSlope(speed, slope);
}

const TOE_OFF_INSTANT = 1e-4;
const fraction = (value: number): number => value - Math.floor(value);
const smooth = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

export function reachAhead(speed: number): number {
  return speed < 0 ? GAIT.backwardReachAhead : GAIT.reachAhead;
}

export interface LegClip {
  readonly running: number;
  readonly share: number;
}

export const NO_LEG_CLIP: LegClip = { running: 0, share: 0 };

export function footOffset(legPhase: number, stride: number, ahead = 0.5, clip: LegClip = NO_LEG_CLIP): { readonly forward: number; readonly lift: number } {
  const s = fraction(legPhase);
  if (s < STANCE_FRACTION) return { forward: stride * (ahead - s / STANCE_FRACTION), lift: 0 };
  const swing = (s - STANCE_FRACTION) / (1 - STANCE_FRACTION);
  const leaving = -(1 - STANCE_FRACTION) / STANCE_FRACTION * GAIT.swingKeepsGroundSpeed;
  const [h00, h10, h01, h11] = [2 * swing ** 3 - 3 * swing ** 2 + 1, swing ** 3 - 2 * swing ** 2 + swing, -2 * swing ** 3 + 3 * swing ** 2, swing ** 3 - swing ** 2];
  const generated = { forward: stride * (h00 * (ahead - 1) + h10 * leaving + h01 * ahead + h11 * leaving), lift: GAIT.footLift * Math.sin(Math.PI * (1 - (1 - swing) ** GAIT.swingRisesEarly)) };
  const fromClip = clipSwingAt(swing, clip.running);
  const clipped = { forward: stride * (ahead - 1 + fromClip.along), lift: (fromClip.lift * LEG) / (1 + GAIT.runLift * clip.running) };
  return { forward: generated.forward + (clipped.forward - generated.forward) * clip.share, lift: generated.lift + (clipped.lift - generated.lift) * clip.share };
}

export function footPitch(legPhase: number): number {
  const s = fraction(legPhase);
  if (s < 0.1) return GAIT.heelStrike * (1 - smooth(s / 0.1));
  if (s < 0.4) return 0;
  if (s < STANCE_FRACTION) return -GAIT.toeOff * smooth((s - 0.4) / 0.2);
  if (s < 0.8) return -GAIT.toeOff * (1 - smooth((s - STANCE_FRACTION) / 0.2));
  return GAIT.heelStrike * smooth((s - 0.8) / 0.2);
}

function weightOnFoot(legPhase: number): number {
  const s = fraction(legPhase);
  return s < STANCE_FRACTION ? smooth(s / GAIT.weightSettles) * smooth((STANCE_FRACTION - s) / GAIT.weightSettles) : 0;
}

interface FootTarget {
  readonly side: Side;
  readonly planted: boolean;
  readonly ankle: Vec3;
  readonly toe: Vec3;
}

interface Terrain {
  readonly ground: FootGround;
  readonly slope: number;
}

const clampHeight = (height: number): number => Math.min(MAX_FOOT_RISE, Math.max(-MAX_FOOT_DROP, height));

function footVector(side: Side, pitch: number): Vec3 {
  return [sideSign(side) * sideSign('R') * REST_FOOT[0], REST_FOOT_LENGTH * Math.sin(pitch), REST_FOOT_LENGTH * Math.cos(pitch)];
}

export function footLevels(heel: number, toe: number): { readonly heel: number; readonly toe: number } {
  const most = LIMB.footReach * GAIT.steepestFoot;
  return { heel: Math.max(heel, toe - most), toe: Math.max(toe, heel - most) };
}

function placeFoot(side: Side, legPhase: number, stance: Stance, heelRaise: number): FootTarget {
  const { stride, weight, terrain, carriage: { turned, wide } } = stance;
  const along = (metres: number): Vec3 => yawed([0, 0, metres], turned);
  const heightUnder = (point: Vec3): number => clampHeight(terrain.ground(point[0] / LIMB.hipHalfWidth, point[2]));
  const offset = footOffset(legPhase, stride, stance.ahead, { running: stance.effort, share: GAIT.legsFromTheClips });
  const forward = offset.forward * weight;
  const lift = offset.lift * weight * (1 + GAIT.uphillLift * Math.max(terrain.slope, 0)) * (1 + GAIT.runLift * stance.effort);
  const at = add(yawed([sideSign(side) * LIMB.hipHalfWidth * (1 + wide), 0, 0], turned), [0, 0, forward]);
  const { heel: heelGround, toe: toeGround } = footLevels(heightUnder(at), heightUnder(add(at, along(LIMB.footReach))));
  const groundPitch = Math.atan2(toeGround - heelGround, LIMB.footReach);
  const planted = fraction(legPhase) < STANCE_FRACTION;
  const pitch = footPitch(legPhase) * weight - heelRaise - GAIT.dashOnToes * stance.dash;
  const foot = footVector(side, REST_FOOT_PITCH + groundPitch + pitch);
  const press = GAIT.press * weight * weightOnFoot(legPhase);
  const toeRest = toeGround + GAIT.toeClearance - press;
  const rolling = pitch < 0 && planted;
  const ankleFromHeel = heelGround + LIMB.ankleHeight + lift - press;
  const ankleY = rolling ? toeRest - foot[1] : Math.max(ankleFromHeel, toeRest - foot[1] + lift);
  const rolledOverToe = pitch < 0 ? footVector(side, REST_FOOT_PITCH + groundPitch)[2] - foot[2] : 0;
  const placed = add(add(at, along(rolledOverToe)), [0, Math.max(ankleY, heelGround + LIMB.ankleHeight - press), 0]);
  const toeFloor = heightUnder(add(placed, along(foot[2]))) + GAIT.toeClearance - press;
  const ankle = add(placed, [0, Math.max(0, toeFloor - placed[1] - foot[1]), 0]);
  return { side, planted, ankle, toe: add(ankle, yawed(foot, turned)) };
}

function highestReachableHip(hipX: number, hipZ: number, ankle: Vec3): number {
  const reach = LEG * 0.995;
  const flat = Math.hypot(hipX - ankle[0], hipZ - ankle[2]);
  return ankle[1] + Math.sqrt(Math.max(reach * reach - flat * flat, 0));
}

function yawed(point: Vec3, yaw: number): Vec3 {
  return rotateAround(point, UP, yaw);
}

function tilted(point: Vec3, lean: number): Vec3 {
  return rotateAround(point, RIGHT, lean);
}

function banked(point: Vec3, side: number): Vec3 {
  return rotateAround(point, FORWARD, -side);
}

interface ClipSwing {
  readonly phase: number;
  readonly running: number;
  readonly share: number;
  readonly carried: (direction: Vec3) => Vec3;
}

function arm(side: Side, shoulder: Vec3, swing: number, pumping: number, dash: number, clip: ClipSwing): Partial<Record<Joint, Vec3>> {
  const rest = (from: Joint, to: Joint): Vec3 => sub(REST_POSE[to], REST_POSE[from]);
  const swung = (v: Vec3): Vec3 => rotateAround(v, RIGHT, -swing);
  const extraBend = GAIT.elbowSwingBend * Math.max(swing, 0) + GAIT.runElbowBend * pumping * (1 - dash) + GAIT.dashElbowBend * dash;
  const curled = (v: Vec3): Vec3 => rotateAround(swung(v), RIGHT, -extraBend);
  const along = (bone: ArmBone, procedural: Vec3): Vec3 =>
    scale(towardClip(procedural, clip.carried(clipArmDirection(bone, side, clip.phase, clip.running)), clip.share), Math.hypot(...procedural));
  const elbow = add(shoulder, along('upperArm', swung(rest(`shoulder${side}`, `elbow${side}`))));
  const wrist = add(elbow, along('foreArm', curled(rest(`elbow${side}`, `wrist${side}`))));
  return {
    [`shoulder${side}`]: shoulder,
    [`elbow${side}`]: elbow,
    [`wrist${side}`]: wrist,
    [`hand${side}`]: add(wrist, along('hand', curled(rest(`wrist${side}`, `hand${side}`)))),
  };
}

const UPPER_BODY: readonly Joint[] = ['pelvis', 'belly', 'chest', 'neck', 'head', 'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR'];
const HEEL_RAISE_PASSES = 8;
const DEGREE = Math.PI / 180;

export interface Lean {
  readonly forward: number;
  readonly side: number;
  readonly feltSlope?: number;
  readonly carriage?: Carriage;
}

export const UPRIGHT: Lean = { forward: 0, side: 0 };

interface Stance {
  readonly lean: Lean;
  readonly carriage: Carriage;
  readonly phase: number;
  readonly legPhase: Readonly<Record<Side, number>>;
  readonly stride: number;
  readonly ahead: number;
  readonly weight: number;
  readonly effort: number;
  readonly dash: number;
  readonly terrain: Terrain;
  readonly idle: IdleMotion;
}

interface Assembly {
  readonly pose: MutablePose;
  readonly shortfall: Readonly<Record<Side, number>>;
}

function assemble(stance: Stance, heelRaise: Readonly<Record<Side, number>>): Assembly {
  const { phase, weight, effort, dash, terrain, carriage } = stance;
  const { turned, sunk, aslant } = carriage;
  const bank = stance.lean.side + aslant;
  const cycle = 2 * Math.PI * phase;
  const feet = {
    L: placeFoot('L', stance.legPhase.L, stance, heelRaise.L),
    R: placeFoot('R', stance.legPhase.R, stance, heelRaise.R),
  };
  const rest = 1 - weight;
  const idle = stance.idle;
  const yaw = GAIT.yaw * weight * Math.cos(cycle) + idle.hipYaw * rest;
  const roll = -GAIT.roll * weight * Math.cos(cycle - 0.6 * Math.PI) + idle.roll * rest;
  const clip = clipBodyAt(phase, effort);
  const clipShare = GAIT.bodyFromTheClips * weight;
  const clipMidHip = scale(add(clip.hipL, clip.hipR), 0.5);
  const towardTheClip = (generated: Vec3, played: Vec3): Vec3 => add(generated, scale(sub(played, generated), clipShare));
  const generatedSway = -GAIT.sway * weight * Math.cos(cycle - 0.6 * Math.PI) + idle.sway * rest;
  const sway = generatedSway + (clipMidHip[0] - generatedSway) * clipShare;
  const hipAhead = clipMidHip[2] * clipShare;
  const hipOffset = (side: Side): Vec3 => yawed(towardTheClip(generatedHipOffset(side), sub(clip[`hip${side}`], clipMidHip)), turned);
  const generatedHipOffset = (side: Side): Vec3 => yawed([sideSign(side) * LIMB.hipHalfWidth, sideSign(side) * roll * LIMB.hipHalfWidth, 0], yaw);
  const generatedHeight = REST_HIP_Y - GAIT.kneeSoftening * weight - GAIT.dashCrouch * dash - GAIT.bob * weight * (1 + GAIT.runBob * effort) * (1 - GAIT.dashBobCalm * dash) * 0.5 * (1 + Math.cos(2 * cycle));
  const desired = generatedHeight + (clipMidHip[1] - generatedHeight) * clipShare - sunk;
  const reachable = (side: Side): number => highestReachableHip(sway + hipOffset(side)[0], hipAhead + hipOffset(side)[2], feet[side].ankle) - hipOffset(side)[1];
  const hipY = Math.min(desired, ...SIDES.map(reachable));
  const midHip: Vec3 = [sway, hipY, hipAhead];
  const feltLean = leanOnSlope(stance.lean.feltSlope ?? terrain.slope, carriage) + stance.lean.forward;
  const lean = GAIT.lean + GAIT.walkLean * weight + GAIT.runLean * effort + GAIT.dashLean * dash + feltLean;
  const pelvisPart = (joint: Joint): Vec3 => add(midHip, yawed(banked(tilted(sub(REST_POSE[joint], REST_MID_HIP), lean * 0.4), bank * 0.5), yaw));
  const belly = pelvisPart('belly');
  const chestYaw = -GAIT.chestCounterYaw * GAIT.yaw * weight * Math.cos(cycle) + idle.chestYaw * rest;
  const breath: Vec3 = [0, idle.breath * rest, idle.breath * rest * 0.4];
  const chestPart = (joint: Joint): Vec3 => add(add(belly, yawed(banked(tilted(sub(REST_POSE[joint], REST_POSE.belly), lean), bank), chestYaw)), breath);
  const neck = chestPart('neck');
  const gaze = yawed(tilted(sub(REST_POSE.head, REST_POSE.neck), lean * (1 - GAIT.headSteadiness) * (1 - dash) + idle.headPitch * rest), idle.headYaw * rest);
  const head = add(neck, gaze);
  const swing = (GAIT.armSwing + GAIT.runArmSwing * effort) * (1 - GAIT.dashArmStillness * dash) * weight * Math.cos(cycle);
  const sweep = GAIT.dashArmSweep * dash;
  const clipSwing: ClipSwing = {
    phase,
    running: effort,
    share: GAIT.armsFromTheClips * weight * (1 - dash),
    carried: (direction) => yawed(banked(direction, bank), chestYaw),
  };

  const legs = SIDES.flatMap((side) => {
    const hip = add(midHip, hipOffset(side));
    const knee = solveTwoBone(hip, feet[side].ankle, LIMB.thigh, LIMB.shin, yawed(FORWARD, turned));
    const toe = add(knee.end, sub(feet[side].toe, feet[side].ankle));
    return [[`hip${side}`, hip], [`knee${side}`, knee.middle], [`ankle${side}`, knee.end], [`toe${side}`, toe]] as const;
  });

  const pose = {
    pelvis: pelvisPart('pelvis'),
    belly,
    chest: chestPart('chest'),
    neck,
    head,
    ...Object.fromEntries(legs),
    ...arm('L', chestPart('shoulderL'), -swing - sweep + idle.armSwing.L * rest, effort, dash, clipSwing),
    ...arm('R', chestPart('shoulderR'), swing - sweep + idle.armSwing.R * rest, effort, dash, clipSwing),
  } as MutablePose;
  UPPER_BODY.forEach((joint) => {
    const played = add(midHip, banked(tilted(sub(clip[joint], clipMidHip), feltLean), bank));
    const mixed = towardTheClip(pose[joint], played);
    const parent = PARENT[joint];
    pose[joint] = parent === null ? mixed : add(pose[parent], scale(normalize(sub(mixed, pose[parent])), length(sub(REST_POSE[joint], REST_POSE[parent]))));
  });
  UPPER_BODY.forEach((joint) => (pose[joint] = add(midHip, yawed(sub(pose[joint], midHip), turned))));
  return { pose, shortfall: { L: Math.max(desired - reachable('L'), 0), R: Math.max(desired - reachable('R'), 0) } };
}

function heelCanLift(legPhase: number, ahead: number): boolean {
  const s = fraction(legPhase);
  return s < STANCE_FRACTION && s > STANCE_FRACTION * Math.max(GAIT.heelOffPhase * 2, ahead);
}

function withHeelsRaised(stance: Stance, carried: Readonly<Record<Side, number>>): { readonly built: Assembly; readonly heelRaise: Readonly<Record<Side, number>> } {
  const heelRaise = { ...carried };
  let built = assemble(stance, heelRaise);
  for (let pass = 0; pass < HEEL_RAISE_PASSES; pass++) {
    const before = { ...heelRaise };
    SIDES.forEach((side) => {
      const bend = hingeBend(built.pose, ANKLES[side]);
      const overBent = bend !== null && bend > ANKLES[side].max ? (bend - ANKLES[side].max) * DEGREE : 0;
      const tooShort = heelCanLift(stance.legPhase[side], stance.ahead) ? built.shortfall[side] / REST_FOOT_LENGTH : 0;
      heelRaise[side] = Math.min(heelRaise[side] + overBent + tooShort, GAIT.maxHeelOff);
    });
    if (SIDES.every((side) => heelRaise[side] === before[side])) break;
    built = assemble(stance, heelRaise);
  }
  return { built, heelRaise };
}

function heelCarriedIntoSwing(stance: Stance, side: Side): number {
  const s = fraction(stance.legPhase[side]);
  const swing = (s - STANCE_FRACTION) / (1 - STANCE_FRACTION);
  if (swing < 0 || swing >= GAIT.heelSettlesBy) return 0;
  const atToeOff: Stance = { ...stance, legPhase: { ...stance.legPhase, [side]: STANCE_FRACTION - TOE_OFF_INSTANT } };
  return withHeelsRaised(atToeOff, { L: 0, R: 0 }).heelRaise[side] * (1 - smooth(swing / GAIT.heelSettlesBy));
}

export function targetPose(phase: number, speed: number, ground: FootGround = FLAT_GROUND, lean: Lean = UPRIGHT, seconds = 0): BodyPose {
  const weight = gaitWeight(speed);
  const slope = Math.max(-1, Math.min(1, (clampHeight(ground(0, GAIT.slopeProbe)) - clampHeight(ground(0, -GAIT.slopeProbe))) / (2 * GAIT.slopeProbe)));
  const ahead = reachAhead(speed);
  const legPhase: Record<Side, number> = { L: walkingPhase(phase, speed), R: walkingPhase(phase + 0.5, speed) };
  const stance: Stance = { lean, carriage: lean.carriage ?? SQUARE_ON, phase, legPhase, weight, effort: runEffort(speed), dash: dashEffort(speed), ahead, idle: idleMotion(seconds), terrain: { ground, slope }, stride: strideOnSlope(speed, slope) };
  const built = withHeelsRaised(stance, { L: heelCarriedIntoSwing(stance, 'L'), R: heelCarriedIntoSwing(stance, 'R') }).built;
  enforceLimits(built.pose);
  return built.pose;
}
