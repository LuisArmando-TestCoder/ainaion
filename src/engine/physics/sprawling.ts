/** @central What becomes of a body that is hit too hard to stay on its feet, for any character. For a moment it has no will: it goes limp with the speed it had and the push it got, and falls as its weight and joints make it fall. Once it lies still it gets up by the way that suits how it lies, starting from the very place of every limb, and hands back a walker that stands. High in the air or in deep water it only comes to its senses, and the fall or the swim goes on. `letFall` makes a body limp that only lost its hold. `meet` tells it of heavy things to watch for and `strike` gives it a blow by hand. The limp body is moved by a `LimpSolver`, a pure step from one state of the joints to the next, so another physics, with its own constraints and contacts, takes its place by being handed in. */
import { bearingOf, GETTING_UP, lyingAs, type LyingBody, risenPose } from '../anim/getting-up.ts';
import { carriedOver, difference, type Difference } from '../anim/carried-over.ts';
import { SWIM } from '../anim/swim.ts';
import type { BodyPose, Joint } from '../body/anatomy.ts';
import { CONTACT_RADIUS, JOINTS, LIMB, PARENT, SIDES } from '../body/anatomy.ts';
import { blendedHand, EASY_HANDS, HAND_SHAPES, type HandsPose } from '../body/hands.ts';
import { bentWithinRange } from '../body/joint-limits.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import type { Loosened } from '../math/loosened.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';
import { carriedPose, carriedRagdoll } from './gateway.ts';
import { type Blow, blowOf, givenBy, type Heavy, type HeavyThings } from './heavy-things.ts';
import { type InMotion, jointVelocities } from './hung-body.ts';
import { NO_INERTIA, thrownOn, felt, middleOfMass as driftOf } from './inertia.ts';
import { createLimpBody } from './limp-body.ts';
import { bodyToWorld } from './posture.ts';
import { type Impact, liftedClearOfGround, type RagdollState } from './ragdoll.ts';
import type { RigidStep } from './rigid/index.ts';
import { createRigidBodies, type Embodied } from './rigid-bodies.ts';
import { limbsOutOfWalls, type Room, roomAround } from './walls.ts';
import { createWalker, type Ground, STEP_UP, type WalkerState } from './walker.ts';

export const SPRAWLING = {
  limp: { least: 0.5, most: 2.6, calmBelow: 0.45, calmFor: 0.12, stillBelow: 1.6, longest: 7 },
  heaves: { every: 0.4, most: 5, speed: 2.4, lifts: 0.7 },
  comesTo: { aloftFor: 0.8, above: 4, inWaterFor: 0.7 },
  hipsOverFeet: 0.944,
  rising: { hurries: 1.3, takesOver: 0.55, turnsPerSecond: 3.5, limbsTurnPerSecond: 12, probe: 0.3, unevenAtMost: 0.4 },
  effort: 0.5,
} as const;

export type SprawlingMeasures = Loosened<typeof SPRAWLING>;
export type SprawlStage = 'limp' | 'rising';

interface Limp {
  readonly stage: 'limp';
  readonly seconds: number;
  readonly calmFor: number;
  readonly heaves: number;
  readonly heavedAt: number;
}

interface Rising {
  readonly stage: 'rising';
  readonly lying: LyingBody;
  readonly from: BodyPose;
  readonly last: BodyPose;
  readonly gap: Difference | null;
  readonly origin: Vec3;
  readonly backs: number;
  readonly share: number;
  readonly seconds: number;
}

const NEWLY_LIMP: Limp = { stage: 'limp', seconds: 0, calmFor: 0, heaves: 0, heavedAt: 0 };

type State = Limp | Rising;

export interface Sprawled {
  readonly walker: WalkerState;
  readonly pose: BodyPose;
  readonly hands: HandsPose;
  readonly impacts: readonly Impact[];
  readonly effort: number;
  readonly hasEnded: boolean;
}

export interface SprawlReading {
  readonly stage: SprawlStage;
  readonly seconds: number;
}

export interface Body {
  readonly walker: WalkerState;
  readonly before: BodyPose;
  readonly shown: BodyPose;
}

export interface Sprawling extends Embodied {
  readonly meet: (things: HeavyThings) => void;
  readonly strike: (blow: Omit<Blow, 'gives'> & { readonly kilograms: number }) => void;
  readonly knockedOver: (body: Body, seconds: number) => Blow | null;
  readonly letFall: (moving: InMotion, seconds: number) => void;
  readonly isSprawling: () => boolean;
  readonly now: () => SprawlReading | null;
  readonly sprawl: (walker: WalkerState, asksToMove: boolean, ground: Ground, seconds: number) => Sprawled;
  readonly follow: (step: RigidStep) => void;
  readonly carry: (passage: Passage) => void;
  readonly abandon: () => void;
  readonly keep: () => Restore;
}

const eachJoint = (make: (joint: Joint) => Vec3): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, make(joint)])) as BodyPose;
const clamped = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
const floorOf = (ground: Ground, at: Vec3): number => ground.under(normalize(at)).radius;

function onto(ground: Ground, at: Vec3): Vec3 {
  const up = normalize(at);
  return scale(up, ground.under(up).radius);
}

function armsOnGround(pose: BodyPose, ground: Ground): BodyPose {
  const sunk = (joint: Joint): number => floorOf(ground, pose[joint]) + CONTACT_RADIUS[joint] - length(pose[joint]);
  return SIDES.reduce<BodyPose>((held, side) => {
    const [shoulder, elbow, wrist, hand] = [pose[`shoulder${side}`], pose[`elbow${side}`], pose[`wrist${side}`], pose[`hand${side}`]];
    const lift = scale(normalize(wrist), Math.max(0, sunk(`wrist${side}`), sunk(`hand${side}`)));
    if (length(lift) === 0 || length(lift) > STEP_UP) return held;
    const arm = solveTwoBone(shoulder, add(wrist, lift), LIMB.upperArm, LIMB.forearm, add(sub(elbow, shoulder), lift));
    return { ...held, [`elbow${side}`]: arm.middle, [`wrist${side}`]: arm.end, [`hand${side}`]: add(arm.end, sub(hand, wrist)) };
  }, pose);
}

function clearOfRoom(pose: BodyPose, room: Room): BodyPose {
  const lifted = bentWithinRange(liftedClearOfGround(limbsOutOfWalls(pose, room), room));
  return armsOnGround(bentWithinRange(armsOnGround(lifted, room.ground)), room.ground);
}

function turnedAtMost(pose: BodyPose, last: BodyPose, most: number): BodyPose {
  const next = {} as Record<Joint, Vec3>;
  JOINTS.forEach((joint) => {
    const parent = PARENT[joint];
    if (parent === null) return (next[joint] = pose[joint]);
    const [was, bone] = [sub(last[joint], last[parent]), sub(pose[joint], pose[parent])];
    const axis = cross(was, bone);
    const turns = Math.atan2(length(axis), dot(was, bone));
    const held = turns <= most ? bone : rotateAround(bone, normalize(axis), most - turns);
    return (next[joint] = add(next[parent], held));
  });
  return next;
}

function turnedToward(from: Vec3, to: Vec3, up: Vec3, most: number): Vec3 {
  const flat = normalize(tangentPart(from, up));
  const angle = Math.atan2(dot(cross(flat, to), up), dot(flat, to));
  return normalize(rotateAround(flat, up, clamped(angle, most)));
}

export function createSprawling(measures: SprawlingMeasures = SPRAWLING): Sprawling {
  const { limp, heaves, comesTo, rising, hipsOverFeet } = measures;
  let rigid = createRigidBodies();
  let body = createLimpBody(rigid);
  let state: State | null = null;
  let given: Blow | null = null;
  let inertia = NO_INERTIA;
  let sources: readonly HeavyThings[] = [];
  const heavies = (): readonly Heavy[] => sources.flatMap((things) => things());

  const walkerBeneath = (walker: WalkerState, pelvis: Vec3, ground: Ground): WalkerState => {
    const up = normalize(pelvis);
    const position = scale(up, Math.max(ground.under(up).radius, length(pelvis) - hipsOverFeet));
    return { ...createWalker(up, walker.forward, ground), position };
  };

  const comeTo = (walker: WalkerState, { pose, velocity, touching }: RagdollState, seconds: number, ground: Ground): WalkerState | null => {
    const up = normalize(pose.pelvis);
    const floor = ground.under(up).radius;
    const water = ground.sea ?? -Infinity;
    const swimsAt = water - SWIM.depth;
    if (swimsAt > floor && length(pose.pelvis) < water && seconds > comesTo.inWaterFor) return { ...walker, position: scale(up, swimsAt) };
    if (seconds < comesTo.aloftFor || length(pose.pelvis) - floor < comesTo.above || touching.size > 0) return null;
    const drift = driftOf(velocity);
    return { ...walker, grounded: false, fallSpeed: -dot(drift, up), speed: dot(drift, walker.forward) };
  };

  const beginsToRise = (pose: BodyPose, ground: Ground): Rising => {
    const up = normalize(pose.pelvis);
    const lying = lyingAs(pose, up);
    const { standsAhead } = GETTING_UP[lying.on];
    const origin = onto(ground, pose.pelvis);
    const isShut = floorOf(ground, add(origin, scale(lying.facing, standsAhead + rising.probe))) > length(origin) + STEP_UP;
    return { stage: 'rising', lying, from: pose, last: pose, gap: null, origin, backs: isShut ? standsAhead + rising.probe : 0, share: 0, seconds: 0 };
  };

  const heavedOff = (now: Limp, pose: BodyPose): Limp => {
    if (now.seconds - now.heavedAt < heaves.every) return now;
    const up = normalize(pose.pelvis);
    body.beneath().forEach((id) => {
      const { at } = rigid.motion(id);
      const aside = tangentPart(sub(at, pose.pelvis), up);
      const away = length(aside) > 0.1 ? normalize(aside) : anyPerpendicular(up);
      rigid.quicken(id, at, add(away, scale(up, heaves.lifts)), heaves.speed);
    });
    return { ...now, heaves: now.heaves + 1, heavedAt: now.seconds };
  };

  const fallsLimp = (walker: WalkerState, before: Limp, ground: Ground, seconds: number): Sprawled => {
    body.feel(ground);
    const ragdoll = body.now();
    const { pose, touching } = ragdoll;
    const pace = length(driftOf(ragdoll.velocity));
    const isDown = touching.size > 0;
    const now: Limp = { ...before, seconds: before.seconds + seconds, calmFor: isDown && pace < limp.calmBelow ? before.calmFor + seconds : 0 };
    const under = walkerBeneath(walker, pose.pelvis, ground);
    const awake = comeTo(under, ragdoll, now.seconds, ground);
    const isCalm = now.seconds > limp.least && now.calmFor > limp.calmFor;
    const isLate = now.seconds > limp.most && isDown && (pace < limp.stillBelow || now.seconds > limp.longest);
    const isReady = isCalm || isLate;
    const isPinned = isReady && now.heaves < heaves.most && body.beneath().length > 0;
    const impacts = body.impacts();
    state = awake ? null : isPinned ? heavedOff(now, pose) : isReady ? beginsToRise(pose, ground) : now;
    if (state?.stage !== 'limp') body.end();
    return { walker: awake ?? under, pose, hands: EASY_HANDS, impacts, effort: 0, hasEnded: awake !== null };
  };

  const getsUp = (walker: WalkerState, now: Rising, asksToMove: boolean, ground: Ground, seconds: number): Sprawled => {
    const { lying, origin, from } = now;
    const { on, facing, lead } = lying;
    const way = GETTING_UP[on];
    const share = Math.min(1, now.share + (seconds * (asksToMove ? rising.hurries : 1)) / way.seconds);
    const spent = now.seconds + seconds;
    const eased = smoothstep(0, 1, share);
    const heart: WalkerState = { ...walker, position: sub(origin, scale(facing, now.backs * eased)), forward: facing };
    const toWorld = bodyToWorld(heart);
    const height = length(heart.position);
    const uneven = (aside: number, ahead: number): number => clamped(floorOf(ground, toWorld([aside, 0, ahead])) - height, rising.unevenAtMost);
    const local = risenPose(on, lead, share, uneven);
    const wanted = eachJoint((joint) => toWorld(local[joint]));
    const gap = now.gap ?? difference(from, wanted);
    const pose = bentWithinRange(carriedOver(wanted, gap, 1 - smoothstep(0, rising.takesOver, spent)));
    const feet = onto(ground, toWorld([0, 0, way.standsAhead * eased]));
    const up = normalize(feet);
    const hasEnded = share >= 1;
    const forward = hasEnded ? normalize(tangentPart(facing, up)) : turnedToward(walker.forward, facing, up, rising.turnsPerSecond * seconds);
    const next = { ...createWalker(up, forward, ground), position: feet };
    const room = roomAround(ground, next);
    const bears = bearingOf(on, lead, share);
    const pressed = (side: 'L' | 'R') => blendedHand(EASY_HANDS[side], { shape: HAND_SHAPES.leaning, palm: scale(up, -1), held: 1 }, bears[side] * smoothstep(0, rising.takesOver, spent));
    const shown = turnedAtMost(clearOfRoom(pose, room), now.last, rising.limbsTurnPerSecond * seconds);
    state = hasEnded ? null : { ...now, last: shown, gap, share, seconds: spent };
    return { walker: next, pose: shown, hands: { L: pressed('L'), R: pressed('R') }, impacts: [], effort: measures.effort, hasEnded };
  };

  return {
    enter: (shared) => {
      body.end();
      [rigid, body] = [shared, createLimpBody(shared)];
    },
    follow: (step) => body.follow(step),
    meet: (things) => {
      sources = [...sources, things];
    },
    strike: ({ kilograms, ...blow }) => {
      given = { ...blow, gives: givenBy(blow.speed, kilograms) };
    },
    knockedOver: ({ walker, before, shown }, seconds) => {
      const up = normalize(walker.position);
      const moves = sub(scale(walker.forward, walker.speed), scale(up, walker.fallSpeed));
      const blow = given ?? (state?.stage === 'limp' ? null : blowOf(shown, moves, heavies(), seconds));
      given = null;
      const carried = inertia;
      inertia = felt(carried, before, shown, seconds);
      if (!blow) return null;
      if (state?.stage !== 'limp') body.begin(shown, thrownOn(inertia, carried, before, shown, blow.trips ?? 0, seconds));
      body.strike(blow);
      state = NEWLY_LIMP;
      return blow;
    },
    letFall: (moving, seconds) => {
      body.begin(moving.shown, jointVelocities(moving, seconds));
      state = NEWLY_LIMP;
    },
    isSprawling: () => state !== null,
    now: () => state && { stage: state.stage, seconds: state.seconds },
    sprawl: (walker, asksToMove, ground, seconds) => (state!.stage === 'limp' ? fallsLimp(walker, state as Limp, ground, seconds) : getsUp(walker, state as Rising, asksToMove, ground, seconds)),
    carry: (passage) => {
      inertia = { before: passage.direction(inertia.before), velocity: passage.direction(inertia.velocity), quickened: passage.direction(inertia.quickened) };
      if (state?.stage === 'limp') {
        const { pose, velocity } = carriedRagdoll(body.now(), passage);
        body.begin(pose, velocity);
      }
      if (state?.stage !== 'rising') return;
      const { from, last, gap, lying, origin } = state;
      state = { ...state, from: carriedPose(from, passage), last: carriedPose(last, passage), origin: passage.point(origin), lying: { ...lying, facing: normalize(passage.direction(lying.facing)) }, gap: gap && { ...gap, pelvis: passage.direction(gap.pelvis) } };
    },
    abandon: () => {
      body.end();
      [state, given, inertia] = [null, null, NO_INERTIA];
    },
    keep: () => {
      const kept = { state, given, inertia };
      const lies = state?.stage === 'limp' ? body.now() : null;
      return () => {
        ({ state, given, inertia } = kept);
        body.end();
        if (lies) body.begin(lies.pose, lies.velocity);
      };
    },
  };
}
