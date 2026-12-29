import { BONES, CONTACT_RADIUS, JOINTS, REST_POSE, type BodyPose, type Joint } from '../body/anatomy.ts';
import { frameOf, toLocal, toWorld } from '../body/frames.ts';
import { enforceLimits, bentWithinRange, type MutablePose } from '../body/joint-limits.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { gravityOf, type Ground } from './walker.ts';
import { offTheSlope, outOfWalls, placedOn, sunkBy, type Place, type PlacedLimb, type Room } from './walls.ts';

export const RAGDOLL = {
  substeps: 8,
  iterations: 8,
  damping: 3,
  friction: 1,
  impactThreshold: 0.25,
  leash: 0.15,
  hauledInPerSecond: 3.6,
  jointedFrom: 0.15,
  straysAtMost: 6,
  swingsAtMost: 12,
  shovesAtMost: 6,
  slipsAtMost: 4,
  limp: { damping: 0.12, groundSoaks: 4, friction: 1, tone: 7, flailsAtMost: 9 },
  inWater: { floats: 1.12, damping: 2.6, sinksOver: 0.2 },
} as const;

export const MUSCLE: Readonly<Record<Joint, number>> = {
  pelvis: 260, belly: 200, chest: 150, neck: 110, head: 70,
  hipL: 220, kneeL: 90, ankleL: 140, toeL: 140,
  hipR: 220, kneeR: 90, ankleR: 140, toeR: 140,
  shoulderL: 120, elbowL: 45, wristL: 50, handL: 50,
  shoulderR: 120, elbowR: 45, wristR: 50, handR: 50,
};

export const MASS: Readonly<Record<Joint, number>> = {
  pelvis: 24, belly: 14, chest: 14, neck: 3, head: 5,
  hipL: 24, kneeL: 4, ankleL: 7, toeL: 7,
  hipR: 24, kneeR: 4, ankleR: 7, toeR: 7,
  shoulderL: 4, elbowL: 2, wristL: 1, handL: 0.6,
  shoulderR: 4, elbowR: 2, wristR: 1, handR: 0.6,
};

export interface RagdollState {
  readonly pose: BodyPose;
  readonly velocity: BodyPose;
  readonly touching: ReadonlySet<Joint>;
}

export interface Impact {
  readonly joint: Joint;
  readonly position: Vec3;
  readonly speed: number;
}

export interface RagdollStep {
  readonly state: RagdollState;
  readonly impacts: readonly Impact[];
}

const ZERO: Vec3 = [0, 0, 0];
const WHOLE_MASS = JOINTS.reduce((sum, joint) => sum + MASS[joint], 0);
const BONE_LENGTHS = BONES.map(([a, b]) => length(sub(REST_POSE[b], REST_POSE[a])));

function mapJoints(make: (joint: Joint) => Vec3): MutablePose {
  return Object.fromEntries(JOINTS.map((joint) => [joint, make(joint)])) as MutablePose;
}

export function createRagdoll(pose: BodyPose): RagdollState {
  return { pose: mapJoints((joint) => pose[joint]), velocity: mapJoints(() => ZERO), touching: new Set() };
}

function solveBones(pose: MutablePose): void {
  BONES.forEach(([a, b], index) => {
    const delta = sub(pose[b], pose[a]);
    const current = length(delta);
    if (current < 1e-9) return;
    const stretch = scale(delta, (current - BONE_LENGTHS[index]!) / current);
    const givenByA = MASS[b] / (MASS[a] + MASS[b]);
    pose[a] = add(pose[a], scale(stretch, givenByA));
    pose[b] = sub(pose[b], scale(stretch, 1 - givenByA));
  });
}

function heaviness(pose: BodyPose): Vec3 {
  return scale(JOINTS.reduce((sum, joint) => add(sum, scale(pose[joint], MASS[joint])), ZERO), 1 / WHOLE_MASS);
}

function keptInRange(pose: MutablePose, isLeashed: boolean): void {
  const before = heaviness(pose);
  enforceLimits(pose, true);
  if (isLeashed) return;
  const thrown = sub(before, heaviness(pose));
  JOINTS.forEach((joint) => (pose[joint] = add(pose[joint], thrown)));
}

function shovedAtMost(pose: MutablePose, from: Vec3, most: number): void {
  const shoved = sub(heaviness(pose), from);
  const far = length(shoved);
  if (far <= most) return;
  const back = scale(shoved, most / far - 1);
  JOINTS.forEach((joint) => (pose[joint] = add(pose[joint], back)));
}

function slippedAtMost(pose: BodyPose, from: BodyPose, velocity: BodyPose, seconds: number): MutablePose {
  const share = Math.min(1, ...JOINTS.map((joint) => ((RAGDOLL.slipsAtMost + length(velocity[joint])) * seconds) / Math.max(1e-9, distanceBetween(pose[joint], from[joint]))));
  return mapJoints((joint) => mix(from[joint], pose[joint], share));
}

interface Contact {
  readonly joint: Joint;
  readonly approach: number;
}

export const ALOFT = { above: 0.25, moved: 0.004 } as const;
const CARRIES_THE_BODY: readonly Joint[] = ['pelvis', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR'];

function placedAloft(ground: Ground): Place {
  const onGround = placedOn(ground);
  let known: PlacedLimb | undefined;
  return (point) => {
    const isAloft = known && length(point) - known.floor > ALOFT.above && distanceBetween(point, known.point) < ALOFT.moved;
    if (known && isAloft) return { point, up: normalize(point), height: length(point), floor: known.floor };
    known = onGround(point);
    return known;
  };
}

function onOrAbove(point: Vec3, ground: Ground): Vec3 {
  const up = normalize(point);
  return scale(up, Math.max(length(point), ground.under(up).radius));
}

function collide(previous: BodyPose, predicted: MutablePose, room: Room, placeOf: Readonly<Record<Joint, Place>>, friction: number, approachOf: (joint: Joint) => number): Contact[] {
  return JOINTS.flatMap((joint) => {
    const placed = outOfWalls(predicted[joint], room, placeOf[joint]);
    predicted[joint] = placed.point;
    const depth = sunkBy(placed) + CONTACT_RADIUS[joint];
    if (depth <= 0) return [];
    const slide = tangentPart(sub(placed.point, previous[joint]), placed.up);
    const grip = Math.min(1, (friction * depth) / Math.max(1e-9, length(slide)));
    const gripped = outOfWalls(sub(placed.point, scale(slide, grip)), room, placeOf[joint]);
    predicted[joint] = offTheSlope(gripped, CONTACT_RADIUS[joint], room, placeOf[joint]);
    return [{ joint, approach: approachOf(joint) }];
  });
}

export function liftedClearOfGround(pose: BodyPose, room: Room): BodyPose {
  const place = placedOn(room.ground);
  const clear = Object.fromEntries(JOINTS.map((joint) => [joint, outOfWalls(pose[joint], room, place)])) as Record<Joint, PlacedLimb>;
  const sunk = Math.max(0, ...CARRIES_THE_BODY.map((joint) => sunkBy(clear[joint])));
  const lift = scale(normalize(pose.pelvis), sunk);
  return mapJoints((joint) => (sunk === 0 && sunkBy(clear[joint]) <= 0 ? clear[joint].point : onOrAbove(add(clear[joint].point, lift), room.ground)));
}

export type BodyIs = 'afoot' | 'aloft' | 'landing' | 'rolling' | 'stumbling' | 'limp';

export interface Surroundings {
  readonly pushedOut?: (point: Vec3, radius: number, before: Vec3, after: number, step: number) => Vec3;
  readonly lifts?: number;
  readonly shoves?: number;
  readonly waterRadius?: number | undefined;
}

const NOTHING_AROUND: Surroundings = {};

interface Carriage {
  readonly point: (point: Vec3) => Vec3;
  readonly direction: (vector: Vec3) => Vec3;
}

function onItsFeet(from: BodyPose, to: BodyPose): Carriage {
  const moved = sub(mix(to.ankleL, to.ankleR, 0.5), mix(from.ankleL, from.ankleR, 0.5));
  return { point: (point) => add(point, moved), direction: (vector) => vector };
}

function withItsPelvis(from: BodyPose, to: BodyPose): Carriage {
  const [before, after] = [frameOf(from, 'pelvis'), frameOf(to, 'pelvis')];
  const direction = (vector: Vec3): Vec3 => toWorld(after, toLocal(before, vector));
  return { direction, point: (point) => add(to.pelvis, direction(sub(point, from.pelvis))) };
}

interface Handling {
  readonly carriage: ((from: BodyPose, to: BodyPose) => Carriage) | null;
  readonly friction: number;
  readonly isLeashed: boolean;
  readonly muscles: number;
  readonly tone: number;
  readonly damping: number;
  readonly groundSoaks: number;
  readonly straysAtMost: number;
  readonly shovesAtMost: number;
}

const HELD_BY_MUSCLES = { muscles: 1, tone: 0, damping: RAGDOLL.damping, groundSoaks: 0, straysAtMost: RAGDOLL.straysAtMost, shovesAtMost: RAGDOLL.shovesAtMost } as const;

const HANDLING: Readonly<Record<BodyIs, Handling>> = {
  afoot: { ...HELD_BY_MUSCLES, carriage: null, friction: RAGDOLL.friction, isLeashed: true },
  aloft: { ...HELD_BY_MUSCLES, carriage: withItsPelvis, friction: RAGDOLL.friction, isLeashed: false },
  landing: { ...HELD_BY_MUSCLES, carriage: onItsFeet, friction: 0, isLeashed: true },
  rolling: { ...HELD_BY_MUSCLES, carriage: withItsPelvis, friction: 0, isLeashed: false },
  stumbling: { ...HELD_BY_MUSCLES, carriage: null, friction: 0, isLeashed: true },
  limp: { damping: RAGDOLL.limp.damping, groundSoaks: RAGDOLL.limp.groundSoaks, friction: RAGDOLL.limp.friction, tone: RAGDOLL.limp.tone, straysAtMost: Infinity, carriage: null, isLeashed: false, muscles: 0, shovesAtMost: Infinity },
};

function carried(state: RagdollState, from: BodyPose, carry: Carriage): { readonly state: RagdollState; readonly from: BodyPose } {
  return {
    state: { ...state, pose: mapJoints((joint) => carry.point(state.pose[joint])), velocity: mapJoints((joint) => carry.direction(state.velocity[joint])) },
    from: mapJoints((joint) => carry.point(from[joint])),
  };
}

function leashed(pose: MutablePose, to: BodyPose, seconds: number): MutablePose {
  const farthest = Math.max(...JOINTS.map((joint) => distanceBetween(pose[joint], to[joint])));
  const share = Math.min(Math.max(0, farthest - RAGDOLL.leash), RAGDOLL.hauledInPerSecond * seconds) / Math.max(1e-9, farthest);
  if (share === 0) return pose;
  const drawn = mapJoints((joint) => mix(pose[joint], to[joint], share));
  const jointed = mapJoints((joint) => drawn[joint]);
  for (let i = 0; i < RAGDOLL.iterations; i++) {
    solveBones(jointed);
    enforceLimits(jointed, true);
  }
  const aside = sub(drawn.pelvis, jointed.pelvis);
  const taken = Math.min(1, share / RAGDOLL.jointedFrom);
  return mapJoints((joint) => mix(drawn[joint], add(jointed[joint], aside), taken));
}

function noWilderThan(velocity: Vec3, led: Vec3, most: number): Vec3 {
  const own = sub(velocity, led);
  const speed = length(own);
  return speed <= most ? velocity : add(led, scale(own, most / speed));
}

function movedAsOne(velocity: BodyPose, pose: BodyPose, share: number): MutablePose {
  const [middle, drift] = [heaviness(pose), heaviness(velocity)];
  const arms = mapJoints((joint) => sub(pose[joint], middle));
  const momentum = JOINTS.reduce((sum, joint) => add(sum, scale(cross(arms[joint], velocity[joint]), MASS[joint])), ZERO);
  const size = length(momentum);
  const axis = size < 1e-6 ? ZERO : scale(momentum, 1 / size);
  const inertia = JOINTS.reduce((sum, joint) => sum + MASS[joint] * length(cross(axis, arms[joint])) ** 2, 0);
  const spin = scale(axis, size / Math.max(1e-6, inertia));
  return mapJoints((joint) => mix(velocity[joint], add(drift, cross(spin, arms[joint])), share));
}

const livelinessOf = (velocity: BodyPose): number => JOINTS.reduce((sum, joint) => sum + MASS[joint] * dot(velocity[joint], velocity[joint]), 0);

function noLivelier(velocity: MutablePose, allowed: number): MutablePose {
  const has = livelinessOf(velocity);
  if (has <= allowed) return velocity;
  const drift = heaviness(velocity);
  const drifts = WHOLE_MASS * dot(drift, drift);
  const keptDrift = scale(drift, Math.min(1, Math.sqrt(allowed / Math.max(1e-9, drifts))));
  const swings = Math.sqrt(Math.max(0, allowed - drifts) / Math.max(1e-9, has - drifts));
  return mapJoints((joint) => add(keptDrift, scale(sub(velocity[joint], drift), swings)));
}

function shovedAside(pose: MutablePose, before: BodyPose, most: number): MutablePose {
  const middle = heaviness(before);
  const aside = tangentPart(sub(heaviness(pose), middle), normalize(middle));
  const surplus = scale(aside, Math.max(0, 1 - most / Math.max(1e-9, length(aside))));
  return mapJoints((joint) => sub(pose[joint], surplus));
}

function flailingAtMost(velocity: MutablePose, most: number): MutablePose {
  const drift = heaviness(velocity);
  const held = mapJoints((joint) => noWilderThan(velocity[joint], drift, most));
  const lost = sub(drift, heaviness(held));
  return mapJoints((joint) => add(held[joint], lost));
}

function withoutBounce(velocity: MutablePose, fell: Vec3, up: Vec3, lifts: number): MutablePose {
  const bounce = dot(heaviness(velocity), up) - Math.max(lifts, dot(fell, up));
  return bounce <= 0 ? velocity : mapJoints((joint) => sub(velocity[joint], scale(up, bounce)));
}

const sunkShare = (point: Vec3, waterRadius: number): number => Math.max(0, Math.min(1, (waterRadius - length(point)) / RAGDOLL.inWater.sinksOver));

export function stepLimp(limp: RagdollState, seconds: number, room: Room, surroundings: Surroundings): RagdollStep {
  return stepRagdoll(limp, limp.pose, limp.pose, seconds, room, 'limp', surroundings);
}

export function stepRagdoll(loose: RagdollState, start: BodyPose, wanted: BodyPose, seconds: number, room: Room, is: BodyIs = 'afoot', { pushedOut, lifts = 0, shoves = 0, waterRadius = -Infinity }: Surroundings = NOTHING_AROUND): RagdollStep {
  const { carriage, friction, isLeashed, muscles, tone, damping, groundSoaks, straysAtMost, shovesAtMost } = HANDLING[is];
  const to = bentWithinRange(wanted);
  const { state, from } = carriage ? carried(loose, start, carriage(start, to)) : { state: loose, from: start };
  const h = seconds / RAGDOLL.substeps;
  const pull = Object.fromEntries(JOINTS.map((joint) => [joint, 1 - Math.exp(-muscles * MUSCLE[joint] * h)])) as Record<Joint, number>;
  const keepIn = (point: Vec3): number => Math.exp(-(damping + (strongest.size > 0 ? groundSoaks : 0) + RAGDOLL.inWater.damping * sunkShare(point, waterRadius)) * h);
  const slackens = 1 - Math.exp(-tone * h);
  const asked = mapJoints((joint) => scale(sub(to[joint], from[joint]), 1 / seconds));
  const led = mapJoints((joint) => noWilderThan(asked[joint], asked.pelvis, RAGDOLL.swingsAtMost));
  const gravity = gravityOf(room.ground, start.pelvis);
  let pose: MutablePose = mapJoints((joint) => state.pose[joint]);
  let velocity: MutablePose = mapJoints((joint) => state.velocity[joint]);
  const placeOf = Object.fromEntries(JOINTS.map((joint) => [joint, placedAloft(room.ground)])) as Record<Joint, Place>;
  const strongest = new Map<Joint, number>();

  for (let substep = 1; substep <= RAGDOLL.substeps; substep++) {
    const blend = substep / RAGDOLL.substeps;
    const predicted = mapJoints((joint) => {
      const fall = scale(normalize(pose[joint]), -gravity * (1 - RAGDOLL.inWater.floats * sunkShare(pose[joint], waterRadius)) * h * h);
      const free = add(add(pose[joint], scale(velocity[joint], h)), fall);
      return mix(free, mix(from[joint], to[joint], blend), pull[joint]);
    });
    const before = pose;
    const free = mapJoints((joint) => scale(sub(predicted[joint], before[joint]), 1 / h));
    const drifting = heaviness(free);
    const allowed = livelinessOf(free) + WHOLE_MASS * shoves ** 2;
    const heavy = heaviness(predicted);
    const willed = mapJoints((joint) => predicted[joint]);
    for (let i = 0; i < RAGDOLL.iterations; i++) {
      solveBones(predicted);
      keptInRange(predicted, isLeashed);
      if (pushedOut) JOINTS.forEach((joint) => (predicted[joint] = pushedOut(predicted[joint], CONTACT_RADIUS[joint], before[joint], substep * h, h)));
      const contacts = collide(before, predicted, room, placeOf, friction, (joint) => -dot(velocity[joint], normalize(before[joint])));
      contacts.forEach((contact) => strongest.set(contact.joint, Math.max(strongest.get(contact.joint) ?? 0, contact.approach)));
    }
    shovedAtMost(predicted, heavy, shovesAtMost * h);
    const pushed = shoves > 0 ? shovedAside(predicted, before, Math.max(length(tangentPart(drifting, normalize(before.pelvis))), shoves) * h) : predicted;
    const settled = friction > 0 ? pushed : slippedAtMost(pushed, willed, velocity, h);
    velocity = mapJoints((joint) => noWilderThan(scale(sub(settled[joint], before[joint]), keepIn(before[joint]) / h), led[joint], straysAtMost));
    if (tone > 0) {
      const up = normalize(settled.pelvis);
      const fallen = withoutBounce(velocity, drifting, up, lifts);
      const calmed = noLivelier(fallen, allowed);
      velocity = movedAsOne(flailingAtMost(calmed, RAGDOLL.limp.flailsAtMost), settled, slackens);
    }
    pose = settled;
  }

  if (isLeashed) pose = leashed(pose, to, seconds);
  const touching = new Set(strongest.keys());
  const impacts = [...strongest]
    .filter(([joint, speed]) => !state.touching.has(joint) && speed > RAGDOLL.impactThreshold)
    .map(([joint, speed]) => ({ joint, position: pose[joint], speed }));
  return { state: { pose, velocity, touching }, impacts };
}
