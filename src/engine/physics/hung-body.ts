/** @central A body that holds on with its hands for dear life while the rest of it is thrown about, one for whoever caught hold in the middle of a crash, for whoever is shaken by a giant or a whale, and for whatever moves next. It is the limp body of `limp-body.ts` with both hands joined to the places they hold: the arms carry it, and trunk, hips, legs, feet and head swing, trail and knock against what is there by their own weight. `control` is how much of its muscles it has, from 0, a wreck, to 1, and is the only thing that tells a desperate grip from a firm one. A hand that is not there yet flies to its hold with the speed it has, and one whose shoulder is wrenched too far lets go while the other holds, so the body turns free under it, and then reaches up again. What holds may move: its places are led along, and a `hide`, the skin of a beast, which is no land, is laid beneath the body as a board that goes with it. */
import { ARM_LIMITS, inComfort, REACHING } from '../anim/reaching.ts';
import { type BodyPose, bySide, type BySide, type Joint, LIMB, type Side, SIDES, sideSign } from '../body/anatomy.ts';
import { frameOf, orthogonalTo, toLocal, toWorld } from '../body/frames.ts';
import { JOINT_LIMITS, type SwingLimit, swingRange } from '../body/joint-limits.ts';
import { bentToward, solveTwoBone, type TwoBone } from '../body/two-bone.ts';
import { type Sprung, sprungToward } from '../mappings/rigging/index.ts';
import type { Quaternion } from '../math/dual-quaternion.ts';
import { NO_TURN } from '../math/quaternion.ts';
import type { Restore } from '../math/restore.ts';
import { add, cross, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { createLimpBody } from './limp-body.ts';
import type { Impact } from './ragdoll.ts';
import { ball, type BodyId, box, type JointId, pointJoint, type RigidPose, type RigidStep } from './rigid/index.ts';
import { MATTERS, type RigidBodies } from './rigid-bodies.ts';
import type { Ground } from './walker.ts';

export const HUNG_BODY = {
  drag: { through: 0.05, turning: 0.9, touching: 0 },
  bendsAhead: 165,
  reaches: { rate: 14, damping: 1, fastest: 5 },
  hide: { half: [1, 1.7, 0.25], sinks: 0.03 },
  grip: 0.02,
  elbows: { eases: 0.15, fastest: 12, straight: 0.001, stretches: 0.995 },
  lets: { beyond: 25, reachesAgainAfter: 0.45, holdsWithin: 0.08 },
} as const;

export interface InMotion {
  readonly before: BodyPose;
  readonly shown: BodyPose;
}

export interface HideBeneath {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly turn: Quaternion;
}

export interface Hanging {
  readonly wanted: BodyPose;
  readonly control: number;
  readonly moving: InMotion;
  readonly hide: HideBeneath | null;
}

export interface HungBody {
  readonly isHanging: () => boolean;
  readonly begin: (hanging: Hanging, seconds: number) => void;
  readonly hang: (hanging: Hanging, ground: Ground, seconds: number) => BodyPose;
  readonly velocity: () => BodyPose;
  readonly follow: (step: RigidStep) => void;
  readonly impacts: () => readonly Impact[];
  readonly end: () => void;
  readonly keep: () => Restore;
}

interface Hand {
  readonly grip: BodyId;
  readonly joint: JointId | null;
  readonly letGoFor: number;
  readonly held: Vec3;
  readonly strays: Sprung<Vec3>;
}

export const everywhere = (pose: BodyPose, change: (at: Vec3, joint: Joint) => Vec3): BodyPose => Object.fromEntries((Object.entries(pose) as [Joint, Vec3][]).map(([joint, at]) => [joint, change(at, joint)])) as unknown as BodyPose;
const atMost = (vector: Vec3, most: number): Vec3 => scale(vector, Math.min(1, most / Math.max(1e-9, length(vector))));

export const jointVelocities = ({ before, shown }: InMotion, seconds: number): BodyPose => everywhere(shown, (at, joint) => scale(sub(at, before[joint]), 1 / seconds));

const DEGREE = Math.PI / 180;
const WRIST_BENDS = Math.min(...JOINT_LIMITS.flatMap((limit) => (limit.kind === 'cone' ? [limit.halfAngle] : []))) * DEGREE;

interface Arm {
  readonly shoulder: Vec3;
  readonly elbow: Vec3;
  readonly wrist: Vec3;
  readonly hand: Vec3;
}

const armOf = (pose: BodyPose, side: Side): Arm => ({ shoulder: pose[`shoulder${side}`], elbow: pose[`elbow${side}`], wrist: pose[`wrist${side}`], hand: pose[`hand${side}`] });
const elbowwards = ({ shoulder, elbow, wrist }: Arm): Vec3 => bentToward(shoulder, elbow, wrist);

function turnedNoFaster(from: Vec3, to: Vec3, axis: Vec3, most: number): Vec3 {
  const [was, goes] = [orthogonalTo(from, axis), orthogonalTo(to, axis)];
  if (length(was) < HUNG_BODY.elbows.straight) return goes;
  const angle = Math.atan2(dot(cross(was, goes), axis), dot(was, goes));
  return rotateAround(was, axis, Math.max(-most, Math.min(most, angle)));
}

function elbowAt(pose: BodyPose, side: Side, wristGoal: Vec3, shown: BodyPose, seconds: number): Vec3 {
  const arm = armOf(pose, side);
  const chest = frameOf(pose, 'chest');
  const [across, down, back] = REACHING.elbowPole;
  const easy = toWorld(chest, [sideSign(side) * across, down, back]);
  const withArm = ({ middle, end }: TwoBone): BodyPose => ({ ...pose, [`elbow${side}`]: middle, [`wrist${side}`]: end, [`hand${side}`]: add(end, sub(arm.hand, arm.wrist)) });
  const comfortable = inComfort(arm.shoulder, wristGoal, [LIMB.upperArm, LIMB.forearm], add(elbowwards(arm), scale(easy, HUNG_BODY.elbows.eases)), ARM_LIMITS[side], withArm);
  const last = toWorld(chest, toLocal(frameOf(shown, 'chest'), elbowwards(armOf(shown, side))));
  return turnedNoFaster(last, sub(comfortable.middle, arm.shoulder), normalize(sub(wristGoal, arm.shoulder)), HUNG_BODY.elbows.fastest * seconds);
}

function withinWrist(hand: Vec3, forearm: Vec3): Vec3 {
  const axis = cross(forearm, hand);
  const bends = Math.atan2(length(axis), dot(forearm, hand));
  return bends <= WRIST_BENDS ? hand : rotateAround(hand, normalize(axis), WRIST_BENDS - bends);
}

export function withHandsAt(pose: BodyPose, places: BySide<Vec3>, shown: BodyPose, seconds: number): BodyPose {
  return SIDES.reduce<BodyPose>((reached, side) => {
    const { shoulder, wrist, hand } = armOf(pose, side);
    const wristGoal = add(wrist, sub(places[side], hand));
    const pole = elbowAt(pose, side, wristGoal, shown, seconds);
    const reaching = (goal: Vec3): TwoBone => solveTwoBone(shoulder, goal, LIMB.upperArm, LIMB.forearm, pole);
    const nearly = reaching(wristGoal);
    const lies = withinWrist(sub(hand, wrist), sub(nearly.end, nearly.middle));
    const { middle, end } = reaching(sub(places[side], lies));
    return { ...reached, [`elbow${side}`]: middle, [`wrist${side}`]: end, [`hand${side}`]: add(end, lies) };
  }, pose);
}

function keptInReach(pose: BodyPose, places: BySide<Vec3>, holding: readonly Side[]): BodyPose {
  return holding.reduce((kept, side) => {
    const { shoulder, wrist, hand } = armOf(kept, side);
    const away = sub(add(wrist, sub(places[side], hand)), shoulder);
    const short = length(away) - (LIMB.upperArm + LIMB.forearm) * HUNG_BODY.elbows.stretches;
    return short > 0 ? everywhere(kept, (at) => add(at, scale(normalize(away), short))) : kept;
  }, pose);
}

const HOME: Vec3 = [0, 0, 0];
const boardBeneath = ({ at, normal, turn }: HideBeneath): RigidPose => ({ at: sub(at, scale(normal, HUNG_BODY.hide.half[2] + HUNG_BODY.hide.sinks)), turn });
const handsOf = (pose: BodyPose): BySide<Vec3> => bySide((side) => pose[`hand${side}`]);

interface HandFelt {
  readonly side: Side;
  readonly goal: Vec3;
  readonly lets: boolean;
  readonly at: Vec3;
  readonly velocity: Vec3;
}

const RIM = Array.from({ length: 24 }, (_, index) => (index / 24) * 2 * Math.PI);
const SHOULDERS = bySide((side) => JOINT_LIMITS.find((limit): limit is SwingLimit => limit.kind === 'swing' && limit.pivot === `shoulder${side}`)!);

const reachToward = (round: number, { forward, backward, outward, inward, side }: SwingLimit): number => {
  const [ahead, aside] = [Math.cos(round), Math.sin(round)];
  return 1 / Math.hypot(ahead / (ahead >= 0 ? forward : backward), aside / (aside >= 0 === (side === 'R') ? outward : inward));
};

export function wrenchOf(pose: BodyPose, limit: SwingLimit): number {
  const { rest, front, side } = swingRange(pose, limit);
  const along = normalize(sub(pose[limit.child], pose[limit.pivot]));
  const [down, ahead, aside] = [dot(along, rest), dot(along, front), dot(along, side)];
  const angle = Math.acos(Math.max(-1, Math.min(1, down))) / DEGREE;
  if (angle <= reachToward(Math.atan2(aside, ahead), limit)) return 0;
  const nearest = Math.max(...RIM.map((round) => {
    const reach = reachToward(round, limit) * DEGREE;
    return down * Math.cos(reach) + Math.sin(reach) * (ahead * Math.cos(round) + aside * Math.sin(round));
  }));
  return Math.acos(Math.max(-1, Math.min(1, nearest))) / DEGREE;
}

const hasHold = ({ joint, strays }: Hand): boolean => joint !== null && length(strays.value) < HUNG_BODY.lets.holdsWithin;

function mostWrenched(pose: BodyPose, hands: BySide<Hand>): Side | null {
  if (!SIDES.every((side) => hasHold(hands[side]))) return null;
  const [worst] = SIDES.map((side) => ({ side, beyond: wrenchOf(pose, SHOULDERS[side]) })).toSorted((a, b) => b.beyond - a.beyond);
  return worst!.beyond > HUNG_BODY.lets.beyond ? worst!.side : null;
}

export function createHungBody(rigid: RigidBodies): HungBody {
  const body = createLimpBody(rigid);
  let hands: BySide<Hand> | null = null;
  let hide: BodyId | null = null;
  let skin: HideBeneath | null = null;

  const end = (): void => {
    body.end();
    if (hands) SIDES.forEach((side) => rigid.remove(hands![side].grip));
    if (hide !== null) rigid.remove(hide);
    [hands, hide, skin] = [null, null, null];
  };

  const grasped = (grip: BodyId, side: Side, at: Vec3): JointId => rigid.join(pointJoint({ one: grip, other: body.boneTo(`hand${side}`), at }));

  const handAfter = (hand: Hand, { side, goal, lets, at, velocity }: HandFelt, seconds: number): Hand => {
    const { grip, joint, held, strays, letGoFor } = hand;
    const moves = sub(goal, held);
    if (joint === null && letGoFor < HUNG_BODY.lets.reachesAgainAfter) return { ...hand, held: goal, letGoFor: letGoFor + seconds };
    if (joint === null) {
      rigid.place(grip, { at });
      return { grip, joint: grasped(grip, side, at), held: goal, letGoFor: 0, strays: { value: sub(at, goal), speed: atMost(sub(velocity, scale(moves, 1 / seconds)), HUNG_BODY.reaches.fastest) } };
    }
    if (lets) {
      rigid.unjoin(joint);
      return { ...hand, joint: null, held: goal, letGoFor: seconds };
    }
    const next = sprungToward(strays, HOME, HUNG_BODY.reaches, seconds);
    rigid.lead(grip, { at: add(add(goal, moves), next.value), turn: NO_TURN }, seconds);
    return { ...hand, held: goal, strays: next };
  };

  const start = (pose: BodyPose, velocity: BodyPose, holds: BySide<Omit<Hand, 'grip' | 'joint'>>, lies: HideBeneath | null): void => {
    end();
    body.begin(pose, velocity, { layer: lies ? 'hung' : 'limb', drag: HUNG_BODY.drag, bendsAhead: HUNG_BODY.bendsAhead, feelsNoLand: ['wristL', 'wristR'] });
    hands = bySide((side) => {
      const at = pose[`hand${side}`];
      const grip = rigid.add({ motion: 'kinematic', layer: 'grip', matter: MATTERS.flesh, parts: [ball([0, 0, 0], HUNG_BODY.grip)], kilograms: 1, at });
      return { ...holds[side], grip, joint: holds[side].letGoFor > 0 ? null : grasped(grip, side, at) };
    });
    skin = lies;
    if (lies) hide = rigid.add({ motion: 'kinematic', layer: 'hide', matter: MATTERS.flesh, parts: [box(HUNG_BODY.hide.half)], kilograms: 1, ...boardBeneath(lies) });
  };

  return {
    isHanging: () => hands !== null,
    velocity: () => body.now().velocity,
    follow: (step) => body.follow(step),
    impacts: () => body.impacts(),
    end,
    begin: ({ wanted, moving, hide: lies }, seconds) => {
      const velocity = jointVelocities(moving, seconds);
      const goesOn = scale(velocity.pelvis, seconds);
      const pose = everywhere(moving.shown, (at) => add(at, goesOn));
      const goals = handsOf(wanted);
      start(pose, velocity, bySide((side) => ({ held: goals[side], letGoFor: 0, strays: { value: sub(pose[`hand${side}`], goals[side]), speed: atMost(velocity[`hand${side}`], HUNG_BODY.reaches.fastest) } })), lies);
    },
    hang: ({ wanted, control, moving, hide: lies }, ground, seconds) => {
      const goals = handsOf(wanted);
      const were = hands!;
      const { pose: fallen, velocity } = body.now();
      const places = bySide((side) => (were[side].joint === null ? fallen[`hand${side}`] : add(goals[side], were[side].strays.value)));
      const pose = withHandsAt(keptInReach(fallen, places, SIDES.filter((side) => hasHold(were[side]))), places, moving.shown, seconds);
      const lets = mostWrenched(fallen, were);
      body.feel(ground);
      body.tighten(wanted, control);
      hands = bySide((side) => handAfter(were[side], { side, goal: goals[side], lets: side === lets, at: fallen[`hand${side}`], velocity: velocity[`hand${side}`] }, seconds));
      if (hide !== null && skin && lies) {
        const moves = sub(lies.at, skin.at);
        rigid.lead(hide, boardBeneath({ ...lies, at: add(lies.at, moves) }), seconds);
        skin = lies;
      }
      return pose;
    },
    keep: () => {
      const [held, lies] = [hands, skin];
      const now = held && body.now();
      return () => {
        end();
        if (held && now) start(now.pose, now.velocity, held, lies);
      };
    },
  };
}
