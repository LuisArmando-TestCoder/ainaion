import { BONES, CONTACT_RADIUS, JOINTS, REST_POSE, type BodyPose, type Joint } from '../body/anatomy.ts';
import { frameOf, toLocal, toWorld } from '../body/frames.ts';
import { enforceLimits, bentWithinRange, type MutablePose } from '../body/joint-limits.ts';
import { add, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { gravityOf, type Ground } from './walker.ts';
import { offTheSlope, outOfWalls, placedOn, sunkBy, type Place, type PlacedLimb, type Room, type WayOut, wayOutOfWalls } from './walls.ts';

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

export const ALOFT = { above: 0.25, moved: 0.004, settled: 0.0001 } as const;
const CARRIES_THE_BODY: readonly Joint[] = ['pelvis', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR'];

function placedAloft(ground: Ground): Place {
  const onGround = placedOn(ground);
  let known: PlacedLimb | undefined;
  return (point) => {
    if (known) {
      const moved = distanceBetween(point, known.point);
      const isAloft = length(point) - known.floor > ALOFT.above;
      if (moved < (isAloft ? ALOFT.moved : ALOFT.settled)) return { point, up: normalize(point), height: length(point), floor: isAloft ? known.floor : known.floor + moved };
    }
    known = onGround(point);
    return known;
  };
}

function onOrAbove(point: Vec3, ground: Ground): Vec3 {
  const up = normalize(point);
  return scale(up, Math.max(length(point), ground.under(up).radius));
}

interface Feeler {
  readonly place: Place;
  readonly out: WayOut;
}

function feelerIn(room: Room): Feeler {
  const place = placedAloft(room.ground);
  return { place, out: wayOutOfWalls(room, place) };
}

function collide(previous: BodyPose, predicted: MutablePose, room: Room, feelers: Readonly<Record<Joint, Feeler>>, friction: number, approachOf: (joint: Joint) => number): Contact[] {
  return JOINTS.flatMap((joint) => {
    const { place, out } = feelers[joint];
    const placed = out(predicted[joint]);
    predicted[joint] = placed.point;
    const depth = sunkBy(placed) + CONTACT_RADIUS[joint];
    if (depth <= 0) return [];
    const slide = tangentPart(sub(placed.point, previous[joint]), placed.up);
    const grip = Math.min(1, (friction * depth) / Math.max(1e-9, length(slide)));
    const gripped = out(sub(placed.point, scale(slide, grip)));
    predicted[joint] = offTheSlope(gripped, CONTACT_RADIUS[joint], room, place);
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

export type BodyIs = 'afoot' | 'aloft' | 'landing' | 'rolling' | 'stumbling';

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
}

const HANDLING: Readonly<Record<BodyIs, Handling>> = {
  afoot: { carriage: null, friction: RAGDOLL.friction, isLeashed: true },
  aloft: { carriage: withItsPelvis, friction: RAGDOLL.friction, isLeashed: false },
  landing: { carriage: onItsFeet, friction: 0, isLeashed: true },
  rolling: { carriage: withItsPelvis, friction: 0, isLeashed: false },
  stumbling: { carriage: null, friction: 0, isLeashed: true },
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

export function stepRagdoll(loose: RagdollState, start: BodyPose, wanted: BodyPose, seconds: number, room: Room, is: BodyIs = 'afoot'): RagdollStep {
  const { carriage, friction, isLeashed } = HANDLING[is];
  const to = bentWithinRange(wanted);
  const { state, from } = carriage ? carried(loose, start, carriage(start, to)) : { state: loose, from: start };
  const h = seconds / RAGDOLL.substeps;
  const pull = Object.fromEntries(JOINTS.map((joint) => [joint, 1 - Math.exp(-MUSCLE[joint] * h)])) as Record<Joint, number>;
  const keep = Math.exp(-RAGDOLL.damping * h);
  const asked = mapJoints((joint) => scale(sub(to[joint], from[joint]), 1 / seconds));
  const led = mapJoints((joint) => noWilderThan(asked[joint], asked.pelvis, RAGDOLL.swingsAtMost));
  const gravity = gravityOf(room.ground, start.pelvis);
  let pose: MutablePose = mapJoints((joint) => state.pose[joint]);
  let velocity: MutablePose = mapJoints((joint) => state.velocity[joint]);
  const feelers = Object.fromEntries(JOINTS.map((joint) => [joint, feelerIn(room)])) as Record<Joint, Feeler>;
  const strongest = new Map<Joint, number>();

  for (let substep = 1; substep <= RAGDOLL.substeps; substep++) {
    const blend = substep / RAGDOLL.substeps;
    const predicted = mapJoints((joint) => {
      const fall = scale(normalize(pose[joint]), -gravity * h * h);
      const free = add(add(pose[joint], scale(velocity[joint], h)), fall);
      return mix(free, mix(from[joint], to[joint], blend), pull[joint]);
    });
    const before = pose;
    const heavy = heaviness(predicted);
    const willed = mapJoints((joint) => predicted[joint]);
    for (let i = 0; i < RAGDOLL.iterations; i++) {
      solveBones(predicted);
      keptInRange(predicted, isLeashed);
      const contacts = collide(before, predicted, room, feelers, friction, (joint) => -dot(velocity[joint], normalize(before[joint])));
      contacts.forEach((contact) => strongest.set(contact.joint, Math.max(strongest.get(contact.joint) ?? 0, contact.approach)));
    }
    shovedAtMost(predicted, heavy, RAGDOLL.shovesAtMost * h);
    const settled = friction > 0 ? predicted : slippedAtMost(predicted, willed, velocity, h);
    velocity = mapJoints((joint) => noWilderThan(scale(sub(settled[joint], before[joint]), keep / h), led[joint], RAGDOLL.straysAtMost));
    pose = settled;
  }

  if (isLeashed) pose = leashed(pose, to, seconds);
  const touching = new Set(strongest.keys());
  const impacts = [...strongest]
    .filter(([joint, speed]) => !state.touching.has(joint) && speed > RAGDOLL.impactThreshold)
    .map(([joint, speed]) => ({ joint, position: pose[joint], speed }));
  return { state: { pose, velocity, touching }, impacts };
}
