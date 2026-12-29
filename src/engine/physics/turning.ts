import { footLevels, GAIT, gaitWeight, phaseRate, STANCE_FRACTION, walkingPhase } from '../anim/gait.ts';
import { LIMB, REST_POSE, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import { ANKLES, hingeBend } from '../body/joint-limits.ts';
import { blendedPose } from '../body/pose-blend.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type Gaze, GAZE, LOOKING_AHEAD, sharedAmongJoints, stepGaze } from './gazing.ts';
import { isDown } from './landing.ts';
import { aloft, sliding, SWIM_TAKES_OVER, swimming, upOf, type Ground, type WalkerIntent, type WalkerState } from './walker.ts';

export const TURNING = {
  headRate: 9,
  footGives: 1.5,
  landingSettles: 0.06,
  slidingSettles: 0.07,
  chestRate: 4.5,
  pelvisRate: 2.6,
  walkingBoost: 3,
  neckTwist: 1,
  spineTwist: 0.55,
  chestTurnsAlong: 0.75,
  pelvisTurnRate: 2.4,
  pelvisCatchesUp: 5,
  footTwist: 0.33,
  kneeTwistShare: 0.28,
  stepYaw: 0.3,
  landingLead: 0.24,
  stepDrift: 0.09,
  stepSeconds: 0.24,
  stepLift: 0.05,
  movingSpeed: 0.05,
  flatReach: 0.32,
  legExtension: 0.995,
  deepestCrouch: 0.2,
  crouchRate: 1.2,
  toeRollShare: 0.8,
  rollStart: 0.15,
  rollFull: 0.45,
  trailingBend: 0.06,
  steepestHeel: 1.05,
  heelHalvings: 7,
  heelRises: { from: 0.15, full: 0.4 },
  footTurnsAtMost: 20,
  swingClears: 0.02,
  evenWithin: 0.15,
  trailLimit: 0.4,
  legStraightens: 1.2,
  gazeLeadStart: 1.1,
  gazeLeadEnd: 1.7,
} as const;

export const FOOTHOLD = { clearance: 0.08, toeRoom: 0.06, within: 0.2, every: 0.04, edge: 0.1, soughtFrom: 0.4 } as const;

export const BODY_PARTS = ['head', 'chest', 'pelvis'] as const;
export type BodyPart = (typeof BODY_PARTS)[number];
export type Facing = Readonly<Record<BodyPart, Vec3>>;

export interface Placement {
  readonly ankle: Vec3;
  readonly toe: Vec3;
  readonly facing: Vec3;
}

type FootMode = 'held' | 'trailing' | 'swinging' | 'stepping' | 'sliding';

export interface FootHold {
  readonly mode: FootMode;
  readonly planted: Placement;
  readonly shown: Placement;
  readonly from: Placement;
  readonly progress: number;
  readonly releaseOffset: Vec3;
  readonly releaseYaw: number;
  readonly stretch: number;
}

export interface TurnState {
  readonly facing: Facing;
  readonly feet: Readonly<Record<Side, FootHold>>;
  readonly crouch: number;
  readonly gaze: Gaze;
  readonly turned: number;
}

export interface TurnStep {
  readonly state: TurnState;
  readonly pose: BodyPose;
  readonly headTurn: number;
  readonly landed: readonly Side[];
}

const PELVIS_GROUP: readonly Joint[] = ['pelvis', 'belly', 'hipL', 'hipR'];
const CHEST_GROUP: readonly Joint[] = ['chest', 'neck', 'head', 'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR'];
const LEG_GROUP = ['kneeL', 'ankleL', 'toeL', 'kneeR', 'ankleR', 'toeR'] as const satisfies readonly Joint[];
const LEG = LIMB.thigh + LIMB.shin;
const restToeOut = (side: Side): number => signedAngle([0, 0, 1], sub(REST_POSE[`toe${side}`], REST_POSE[`ankle${side}`]), [0, 1, 0]);
export const REST_TOE_OUT: Readonly<Record<Side, number>> = { L: restToeOut('L'), R: restToeOut('R') };
const RATE: Readonly<Record<BodyPart, number>> = { head: TURNING.headRate, chest: TURNING.chestRate, pelvis: TURNING.pelvisRate };

const smooth = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
const clamp = (value: number, limit: number): number => Math.max(-limit, Math.min(limit, value));

export function signedAngle(from: Vec3, to: Vec3, up: Vec3): number {
  return Math.atan2(dot(up, cross(from, to)), dot(from, to));
}

function flat(v: Vec3, up: Vec3): Vec3 {
  return normalize(tangentPart(v, up));
}

function placementOf(pose: BodyPose, side: Side, up: Vec3): Placement {
  const ankle = pose[`ankle${side}`];
  const toe = pose[`toe${side}`];
  return { ankle, toe, facing: flat(sub(toe, ankle), up) };
}

const groundAt = (ground: Ground, point: Vec3): number => ground.under(normalize(point)).radius;

export function plantAt(ground: Ground, ankle: Vec3, facing: Vec3): Placement {
  const toe = add(scale(normalize(ankle), groundAt(ground, ankle) + LIMB.ankleHeight), scale(facing, LIMB.footReach));
  const levels = footLevels(groundAt(ground, ankle), groundAt(ground, toe));
  return { ankle: scale(normalize(ankle), levels.heel + LIMB.ankleHeight), toe: scale(normalize(toe), levels.toe + GAIT.toeClearance), facing };
}

export function onOneStep(ground: Ground, ankle: Vec3, facing: Vec3): Vec3 {
  const { clearance, within, every } = FOOTHOLD;
  const heightAt = (metres: number): number => ground.under(normalize(add(ankle, scale(facing, metres)))).radius;
  const isWhole = (shift: number): boolean => {
    const [behind, heel, toe] = [heightAt(shift - clearance), heightAt(shift), heightAt(shift + LIMB.footReach + FOOTHOLD.toeRoom)];
    return Math.max(Math.abs(behind - heel), Math.abs(toe - heel)) < FOOTHOLD.edge;
  };
  if (isWhole(0)) return ankle;
  for (let shift = every; shift <= within; shift += every) {
    const whole = [shift, -shift].find(isWhole);
    if (whole !== undefined) return add(ankle, scale(facing, whole));
  }
  return ankle;
}

function landed(ground: Ground, arriving: Placement): FootHold {
  return { ...held(plantAt(ground, onOneStep(ground, arriving.ankle, arriving.facing), arriving.facing)), from: arriving, progress: 0 };
}

function settling(hold: FootHold): Placement {
  if (hold.progress >= 1) return hold.planted;
  const share = smooth(hold.progress);
  const { from, planted } = hold;
  const isStretched = distanceBetween(from.ankle, planted.toe) > LIMB.foot * TURNING.footGives;
  return { ...planted, ankle: mix(from.ankle, planted.ankle, share), toe: isStretched ? mix(from.toe, planted.toe, share) : planted.toe };
}

function pressedIn(placement: Placement, up: Vec3, depth: number): Placement {
  const sink = scale(up, -depth);
  return { ...placement, ankle: add(placement.ankle, sink), toe: add(placement.toe, sink) };
}

const UNMEASURED = Infinity;

function held(planted: Placement): FootHold {
  return { mode: 'held', planted, shown: planted, from: planted, progress: 1, releaseOffset: [0, 0, 0], releaseYaw: 0, stretch: UNMEASURED };
}

export function createTurnState(pose: BodyPose, walker: WalkerState, ground: Ground): TurnState {
  const up = upOf(walker);
  const plant = (side: Side): FootHold => {
    const at = placementOf(pose, side, up);
    return held(plantAt(ground, at.ankle, at.facing));
  };
  return { facing: { head: walker.forward, chest: walker.forward, pelvis: walker.forward }, feet: { L: plant('L'), R: plant('R') }, crouch: 0, gaze: LOOKING_AHEAD, turned: 0 };
}

const headingOf = (walker: WalkerState, turned: number): Vec3 => rotateAround(walker.forward, upOf(walker), turned);

export function steered(intent: WalkerIntent, state: TurnState, walker: WalkerState): WalkerIntent {
  const lead = Math.abs(signedAngle(state.facing.pelvis, headingOf(walker, state.turned), upOf(walker)));
  const waiting = smooth((lead - TURNING.gazeLeadStart) / (TURNING.gazeLeadEnd - TURNING.gazeLeadStart));
  return { ...intent, turn: intent.turn * (1 - waiting) };
}

function follow(previous: Vec3, toward: Vec3, up: Vec3, rate: number, seconds: number, fastest = Infinity): Vec3 {
  const carried = flat(previous, up);
  return flat(rotateAround(carried, up, clamp(signedAngle(carried, toward, up) * (1 - Math.exp(-rate * seconds)), fastest * seconds)), up);
}

function within(facing: Vec3, anchor: Vec3, up: Vec3, limit: number): Vec3 {
  return rotateAround(anchor, up, clamp(signedAngle(anchor, facing, up), limit));
}

function nextFacing(state: TurnState, walker: WalkerState, toeOut: Readonly<Record<Side, number>>, turned: number, seconds: number): Facing {
  const up = upOf(walker);
  const { facing } = state;
  const boost = 1 + TURNING.walkingBoost * gaitWeight(walker.speed);
  const eager = follow(facing.pelvis, headingOf(walker, turned), up, RATE.pelvis * boost, seconds, TURNING.pelvisTurnRate);
  const overTheFeet = SIDES.filter((side) => state.feet[side].mode === 'held').reduce((turned, side) => within(turned, flat(rotateAround(state.feet[side].planted.facing, up, -toeOut[side]), up), up, TURNING.footTwist), eager);
  const pelvis = flat(rotateAround(flat(facing.pelvis, up), up, clamp(signedAngle(flat(facing.pelvis, up), overTheFeet, up), TURNING.pelvisCatchesUp * seconds)), up);
  const chest = within(follow(facing.chest, headingOf(walker, turned * TURNING.chestTurnsAlong), up, RATE.chest * boost, seconds), pelvis, up, TURNING.spineTwist * (1 - smooth(walker.swim / SWIM_TAKES_OVER)));
  const head = within(follow(facing.head, walker.forward, up, RATE.head * boost, seconds), chest, up, TURNING.neckTwist);
  return { head, chest, pelvis };
}

function lookingRound({ feet }: TurnState, facing: Facing, gaze: Gaze, walker: WalkerState, swing: number): Facing {
  if (gaze.around === 0) return facing;
  const up = upOf(walker);
  const { reaches } = GAZE;
  const turned = sharedAmongJoints(gaze.around, gaitWeight(walker.speed));
  const by = (from: Vec3, angle: number): Vec3 => flat(rotateAround(from, up, angle), up);
  const pelvis = SIDES.filter((side) => feet[side].mode === 'held').reduce((hips, side) => within(hips, by(feet[side].planted.facing, -REST_TOE_OUT[side]), up, reaches.pelvis), by(facing.pelvis, turned.pelvis));
  const twist = clamp(signedAngle(pelvis, by(facing.chest, turned.pelvis + turned.chest), up), reaches.chest);
  const chest = by(pelvis, clamp(twist + swing, GAZE.spineWithItsSwing) - swing);
  const head = within(by(facing.head, turned.pelvis + turned.chest + turned.head), chest, up, reaches.head);
  return { head, chest, pelvis };
}

function aboutAxis(point: Vec3, pivot: Vec3, up: Vec3, angle: number): Vec3 {
  return add(pivot, rotateAround(sub(point, pivot), up, angle));
}

function turnedToward(from: Vec3, to: Vec3, up: Vec3, share: number): Vec3 {
  return flat(rotateAround(from, up, signedAngle(from, to, up) * share), up);
}

interface FootContext {
  readonly up: Vec3;
  readonly ground: Ground;
  readonly gaitPlanted: boolean;
  readonly swing: number;
  readonly metresLeft: number;
  readonly travel: Vec3;
  readonly gait: Placement;
  readonly comfort: Placement;
  readonly landing: Placement;
  readonly hip: Vec3;
  readonly mayStep: boolean;
  readonly seconds: number;
}

export function discomfort(planted: Placement, context: Pick<FootContext, 'comfort' | 'up' | 'hip'>): number {
  const yaw = Math.abs(signedAngle(planted.facing, context.comfort.facing, context.up)) / TURNING.stepYaw;
  const drift = length(tangentPart(sub(planted.ankle, context.comfort.ankle), context.up)) / TURNING.stepDrift;
  const stretch = length(tangentPart(sub(planted.ankle, context.hip), context.up)) / TURNING.flatReach;
  return Math.max(yaw, drift, stretch);
}

function noStraighterThan(hip: Vec3, ankle: Vec3, farthest: number): Vec3 {
  const reach = sub(ankle, hip);
  const far = length(reach);
  return far <= farthest ? ankle : add(hip, scale(reach, farthest / far));
}

function raisedIntoReach(hip: Vec3, ankle: Vec3, up: Vec3): Vec3 {
  const offset = sub(hip, ankle);
  const farthest = LEG * TURNING.legExtension;
  const across = length(tangentPart(offset, up));
  return add(ankle, scale(up, Math.max(0, dot(offset, up) - Math.sqrt(Math.max(farthest ** 2 - across ** 2, 0)))));
}

function towardAFoothold(ankle: Vec3, { ground, gait, travel, swing, metresLeft }: FootContext): Vec3 {
  const share = smooth((swing - FOOTHOLD.soughtFrom) / (1 - FOOTHOLD.soughtFrom));
  if (share <= 0) return ankle;
  const landing = add(ankle, scale(travel, metresLeft));
  return add(ankle, scale(sub(onOneStep(ground, landing, gait.facing), landing), share));
}

function evenGrade(ground: Ground, from: Vec3, to: Vec3): number {
  const [start, end] = [groundAt(ground, from), groundAt(ground, to)];
  const strays = (share: number): number => Math.abs(groundAt(ground, mix(from, to, share)) - start - (end - start) * share);
  const isEven = [0.25, 0.5, 0.75].every((share) => strays(share) <= TURNING.evenWithin * Math.abs(end - start));
  return isEven ? Math.min(1, Math.abs(end - start) / LIMB.footReach) : 0;
}

function overTheSlope(placement: Placement, up: Vec3, ground: Ground, swing: number): Placement {
  const grade = evenGrade(ground, placement.ankle, placement.toe);
  if (grade === 0) return placement;
  const sunk = Math.max(groundAt(ground, placement.ankle) + LIMB.ankleHeight - length(placement.ankle), groundAt(ground, placement.toe) + GAIT.toeClearance - length(placement.toe));
  return pressedIn(placement, up, -Math.max(0, sunk + TURNING.swingClears * grade * Math.sin(Math.PI * swing)));
}

function turnedAtMost(from: Vec3, to: Vec3, most: number): Vec3 {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(normalize(from), normalize(to)))));
  return angle <= most ? to : scale(normalize(mix(normalize(from), normalize(to), most / angle)), length(to));
}

function released(hold: FootHold, context: FootContext, mode: FootMode): FootHold {
  const { gait, up } = context;
  const fresh = hold.mode === 'held' || hold.mode === 'stepping';
  const releaseOffset = fresh ? sub(hold.shown.ankle, gait.ankle) : hold.releaseOffset;
  const releaseYaw = fresh ? signedAngle(gait.facing, hold.shown.facing, up) : hold.releaseYaw;
  const fade = 1 - smooth(context.swing);
  const swung = add(gait.ankle, scale(releaseOffset, fade));
  const ankle = noStraighterThan(context.hip, mode === 'swinging' ? towardAFoothold(swung, context) : swung, hold.stretch + TURNING.legStraightens * context.seconds);
  const reach = turnedAtMost(sub(hold.shown.toe, hold.shown.ankle), rotateAround(sub(gait.toe, gait.ankle), up, releaseYaw * fade), TURNING.footTurnsAtMost * context.seconds);
  const free = { ankle, toe: add(ankle, reach), facing: flat(reach, up) };
  const shown = mode === 'swinging' ? overTheSlope(free, up, context.ground, context.swing) : free;
  return { ...hold, mode, shown, progress: 1, releaseOffset, releaseYaw };
}

function aheadOfHip(hip: Vec3, planted: Placement): boolean {
  return dot(sub(planted.ankle, hip), planted.facing) > 0;
}

function overreached(hold: FootHold, context: FootContext): boolean {
  const { planted } = hold;
  if (aheadOfHip(context.hip, planted)) return distanceBetween(context.hip, planted.ankle) > LEG * TURNING.legExtension;
  return length(tangentPart(sub(planted.ankle, context.hip), context.up)) > TURNING.trailLimit;
}

function flyingFoot(hold: FootHold, { gait }: FootContext): FootHold {
  return { ...hold, mode: 'swinging', shown: gait, progress: 1, releaseOffset: [0, 0, 0], releaseYaw: 0 };
}

function slidingFoot(hold: FootHold, { gait, up, seconds }: FootContext): FootHold {
  const isFresh = hold.mode !== 'sliding';
  const fade = Math.exp(-seconds / TURNING.slidingSettles);
  const releaseOffset = scale(isFresh ? sub(hold.shown.ankle, gait.ankle) : hold.releaseOffset, fade);
  const [was, reach] = [sub(hold.shown.toe, hold.shown.ankle), sub(gait.toe, gait.ankle)];
  const turned = scale(normalize(mix(was, reach, 1 - fade)), length(reach));
  const ankle = add(gait.ankle, releaseOffset);
  return { ...hold, mode: 'sliding', shown: { ankle, toe: add(ankle, turned), facing: flat(turned, up) }, progress: 1, releaseOffset, releaseYaw: 0 };
}

function walkingFoot(hold: FootHold, context: FootContext): FootHold {
  if (!context.gaitPlanted) return released(hold, context, 'swinging');
  if (hold.mode === 'trailing' || (hold.mode === 'held' && overreached(hold, context))) return released(hold, context, 'trailing');
  return hold.mode === 'held' ? hold : landed(context.ground, hold.shown);
}

function standingFoot(hold: FootHold, context: FootContext): FootHold {
  const { up } = context;
  if (hold.mode !== 'held' && hold.mode !== 'stepping') return landed(context.ground, hold.shown);
  if (hold.mode === 'held') {
    const uneasy = discomfort(hold.planted, context) > 1;
    return uneasy && context.mayStep ? { ...hold, mode: 'stepping', from: hold.planted, progress: 0 } : hold;
  }
  const landing = plantAt(context.ground, context.landing.ankle, context.landing.facing);
  const progress = Math.min(1, hold.progress + context.seconds / TURNING.stepSeconds);
  if (progress >= 1) return held(landing);
  const eased = smooth(progress);
  const arc = scale(up, TURNING.stepLift * Math.sin(Math.PI * progress));
  const facing = turnedToward(hold.from.facing, landing.facing, up, eased);
  const ankle = add(mix(hold.from.ankle, landing.ankle, eased), arc);
  return { ...hold, progress, shown: { ankle, toe: add(mix(hold.from.toe, landing.toe, eased), arc), facing } };
}

export function swingProgress(legPhase: number, speed: number): number {
  if (legPhase < STANCE_FRACTION) return 0;
  const through = (legPhase - STANCE_FRACTION) / (1 - STANCE_FRACTION);
  return speed < 0 ? 1 - through : through;
}

export function metresToLanding(walker: WalkerState, through: number): number {
  return ((1 - smooth(through)) * walker.speed) / Math.max(1e-6, phaseRate(walker.speed, walker.slope));
}

function legReach(across: number): number {
  const trailing = smooth((across - TURNING.rollStart) / (TURNING.rollFull - TURNING.rollStart));
  return LEG * (TURNING.legExtension - TURNING.trailingBend * trailing);
}

export function rolledOntoToe(hip: Vec3, planted: Placement, up: Vec3): Placement {
  if (aheadOfHip(hip, planted)) return planted;
  const heelward = scale(planted.facing, -1);
  const fromToe = sub(hip, planted.toe);
  const hipBack = dot(fromToe, heelward);
  const hipUp = dot(fromToe, up);
  const aside = length(sub(fromToe, add(scale(heelward, hipBack), scale(up, hipUp))));
  const reach = Math.sqrt(Math.max(legReach(length(tangentPart(sub(hip, planted.ankle), up))) ** 2 - aside * aside, 1e-6));
  const flatHeel = sub(planted.ankle, planted.toe);
  const heel: readonly [number, number] = [dot(flatHeel, heelward), dot(flatHeel, up)];
  if (Math.hypot(hipBack - heel[0], hipUp - heel[1]) <= reach) return planted;
  const foot = Math.hypot(...heel);
  const span = Math.hypot(hipBack, hipUp);
  const alongToe = Math.min(foot, (foot * foot - reach * reach + span * span) / (2 * span));
  const radius = Math.sqrt(Math.max(foot * foot - alongToe * alongToe, 0));
  const toward: readonly [number, number] = [hipBack / span, hipUp / span];
  const lifted = [-1, 1]
    .map((sign): readonly [number, number] => [toward[0] * alongToe - sign * toward[1] * radius, toward[1] * alongToe + sign * toward[0] * radius])
    .reduce((best, option) => (option[0] > best[0] ? option : best));
  const steepest = foot * Math.sin(TURNING.steepestHeel);
  const raised: readonly [number, number] = lifted[1] > steepest ? [foot * Math.cos(TURNING.steepestHeel), steepest] : lifted;
  return { ...planted, ankle: add(planted.toe, add(scale(heelward, raised[0]), scale(up, raised[1]))) };
}

function onItsToe(placement: Placement, up: Vec3, angle: number): Placement {
  return { ...placement, ankle: add(placement.toe, rotateAround(sub(placement.ankle, placement.toe), normalize(cross(up, placement.facing)), angle)) };
}

const steepShare = (grade: number): number => smooth((grade - TURNING.heelRises.from) / (TURNING.heelRises.full - TURNING.heelRises.from));

function heelRaisedForTheAnkle(placement: Placement, up: Vec3, bendOn: (shown: Placement) => number, most: number, share: number): Placement {
  if (share <= 0 || bendOn(placement) <= most) return placement;
  let tooLow = 0;
  let enough: number = TURNING.steepestHeel;
  for (let halving = 0; halving < TURNING.heelHalvings; halving++) {
    const middle = (tooLow + enough) / 2;
    if (bendOn(onItsToe(placement, up, middle)) > most) tooLow = middle;
    else enough = middle;
  }
  return onItsToe(placement, up, enough * share);
}

function crouchFor(hip: Vec3, planted: Placement, up: Vec3): number {
  const offset = sub(hip, planted.toe);
  const rise = dot(offset, up);
  const across = length(tangentPart(offset, up));
  const reach = LEG * TURNING.legExtension + distanceBetween(planted.ankle, planted.toe) * TURNING.toeRollShare;
  return Math.max(0, rise - Math.sqrt(Math.max(reach * reach - across * across, 0)));
}

export function stepTurning(state: TurnState, target: BodyPose, walker: WalkerState, seconds: number, ground: Ground, looksToward: Vec3 | null = null, turned = 0): TurnStep {
  const up = upOf(walker);
  const heading = headingOf(walker, turned);
  const offTheGround = aloft(walker) || isDown(walker.landing);
  const moving = Math.abs(walker.speed) > TURNING.movingSpeed || swimming(walker) || offTheGround;
  const toeOutOf = (side: Side): number => (moving ? REST_TOE_OUT[side] : signedAngle(heading, placementOf(target, side, up).facing, up));
  const goingAlong = nextFacing(state, walker, { L: toeOutOf('L'), R: toeOutOf('R') }, turned, seconds);
  const gaze = stepGaze(state.gaze, looksToward && signedAngle(walker.forward, flat(looksToward, up), up), seconds);
  const swing = signedAngle(flat(frameOf(target, 'pelvis').forward, up), flat(frameOf(target, 'chest').forward, up), up);
  const facing = lookingRound(state, goingAlong, gaze, walker, swing);
  const lagOfHips = signedAngle(heading, goingAlong.pelvis, up);
  const lag = (part: BodyPart): number => signedAngle(heading, facing[part], up);
  const pivot = mix(target.hipL, target.hipR, 0.5);
  const pose: Record<Joint, Vec3> = { ...target };
  PELVIS_GROUP.forEach((joint) => (pose[joint] = aboutAxis(target[joint], pivot, up, lag('pelvis'))));
  CHEST_GROUP.forEach((joint) => (pose[joint] = aboutAxis(target[joint], pivot, up, lag('chest'))));

  const legPhase: Record<Side, number> = { L: walkingPhase(walker.phase, walker.speed), R: walkingPhase(walker.phase + 0.5, walker.speed) };
  const ahead = clamp(-lagOfHips, TURNING.landingLead) + lagOfHips;
  const turnedBy = (placement: Placement, angle: number): Placement => ({
    ankle: aboutAxis(placement.ankle, pivot, up, angle),
    toe: aboutAxis(placement.toe, pivot, up, angle),
    facing: flat(rotateAround(placement.facing, up, angle), up),
  });
  const contextFor = (side: Side, mayStep: boolean): FootContext => {
    const gait = placementOf(target, side, up);
    return {
      up,
      ground,
      gaitPlanted: legPhase[side] < STANCE_FRACTION && !sliding(walker) && !swimming(walker) && !offTheGround,
      swing: swingProgress(legPhase[side], walker.speed),
      metresLeft: metresToLanding(walker, swingProgress(legPhase[side], walker.speed)),
      travel: walker.forward,
      gait,
      comfort: turnedBy(gait, lagOfHips),
      landing: turnedBy(gait, ahead),
      hip: pose[`hip${side}`],
      mayStep,
      seconds,
    };
  };
  const unease = (side: Side): number => discomfort(state.feet[side].planted, contextFor(side, false));
  const turningToward = sideSign('R') * signedAngle(heading, state.facing.pelvis, up) > 0 ? 'R' : 'L';
  const firstToStep: Side = Math.abs(unease('L') - unease('R')) < 0.05 ? turningToward : unease('L') > unease('R') ? 'L' : 'R';
  const other = (side: Side): Side => (side === 'L' ? 'R' : 'L');
  const feet = Object.fromEntries(
    SIDES.map((side) => {
      const mayStep = state.feet[other(side)].mode === 'held' && side === firstToStep;
      const context = contextFor(side, mayStep);
      return [side, offTheGround ? flyingFoot(state.feet[side], context) : walker.slide > 0 ? slidingFoot(state.feet[side], context) : moving ? walkingFoot(state.feet[side], context) : standingFoot(state.feet[side], context)];
    }),
  ) as Record<Side, FootHold>;

  const wantedCrouch = (1 - smooth(walker.swim / SWIM_TAKES_OVER)) * Math.min(TURNING.deepestCrouch, Math.max(...SIDES.filter((side) => feet[side].mode === 'held').map((side) => crouchFor(pose[`hip${side}`], feet[side].planted, up)), 0));
  const crouch = state.crouch + clamp(wantedCrouch - state.crouch, TURNING.crouchRate * seconds);
  [...PELVIS_GROUP, ...CHEST_GROUP].forEach((joint) => (pose[joint] = sub(pose[joint], scale(up, crouch))));

  const shownFeet = Object.fromEntries(
    SIDES.map((side) => {
      const hold = feet[side];
      if (hold.mode !== 'held') return [side, hold];
      const settled = { ...hold, progress: Math.min(1, hold.progress + seconds / TURNING.landingSettles) };
      const foot = pressedIn(settling(settled), up, GAIT.press * gaitWeight(walker.speed));
      return [side, { ...settled, shown: settled.progress < 1 ? foot : rolledOntoToe(pose[`hip${side}`], foot, up) }];
    }),
  ) as Record<Side, FootHold>;
  const kneesToward = (side: Side, shown: Placement): Vec3 => {
    const walking = turnedToward(facing.pelvis, shown.facing, up, TURNING.kneeTwistShare);
    return walker.slide > 0 ? mix(walking, normalize(sub(target[`knee${side}`], mix(target[`hip${side}`], target[`ankle${side}`], 0.5))), smooth(walker.slide)) : walking;
  };
  const legOn = (side: Side, shown: Placement): Partial<BodyPose> => {
    const hip = pose[`hip${side}`];
    const leg = solveTwoBone(hip, feet[side].mode === 'held' ? raisedIntoReach(hip, shown.ankle, up) : shown.ankle, LIMB.thigh, LIMB.shin, kneesToward(side, shown));
    return { [`knee${side}`]: leg.middle, [`ankle${side}`]: leg.end, [`toe${side}`]: add(leg.end, sub(shown.toe, shown.ankle)) };
  };
  SIDES.filter(() => !offTheGround).forEach((side) => {
    const { mode, shown } = shownFeet[side];
    const bendOn = (placement: Placement): number => hingeBend({ ...pose, ...legOn(side, placement) }, ANKLES[side]) ?? 0;
    const stands = mode === 'held' ? heelRaisedForTheAnkle(shown, up, bendOn, ANKLES[side].max, steepShare(evenGrade(ground, shown.ankle, shown.toe))) : shown;
    Object.assign(pose, blendedPose({ ...pose, ...legOn(side, stands) }, pose, walker.air * (1 - walker.swim)));
  });
  const stroke = Object.fromEntries(LEG_GROUP.map((joint) => [joint, sub(aboutAxis(target[joint], pivot, up, lag('pelvis')), scale(up, crouch))])) as Pick<BodyPose, (typeof LEG_GROUP)[number]>;
  const settled = blendedPose(pose, { ...pose, ...stroke }, smooth(walker.swim / SWIM_TAKES_OVER));
  const measured = Object.fromEntries(SIDES.map((side) => [side, { ...shownFeet[side], stretch: distanceBetween(settled[`hip${side}`], settled[`ankle${side}`]) }])) as Record<Side, FootHold>;
  const landed = SIDES.filter((side) => feet[side].mode === 'held' && state.feet[side].mode !== 'held');
  return { state: { facing: goingAlong, feet: measured, crouch, gaze, turned }, pose: settled, headTurn: signedAngle(facing.chest, facing.head, up), landed };
}
