import { BONES, CONTACT_RADIUS, JOINTS, REST_POSE, type BodyPose, type Joint } from '../body/anatomy.ts';
import { frameOf, toLocal, toWorld } from '../body/frames.ts';
import { enforceLimits, type MutablePose } from '../body/joint-limits.ts';
import { add, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { GRAVITY, STEP_UP, type Ground } from './walker.ts';

export const RAGDOLL = {
  substeps: 8,
  iterations: 8,
  damping: 3,
  friction: 1,
  impactThreshold: 0.25,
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

interface Contact {
  readonly joint: Joint;
  readonly approach: number;
}

export const ALOFT = { above: 0.25, moved: 0.004 } as const;
export const WALLS = { retreats: 8, retreatBy: 0.06 } as const;
const CARRIES_THE_BODY: readonly Joint[] = ['pelvis', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR'];

interface Placed {
  readonly point: Vec3;
  readonly up: Vec3;
  readonly height: number;
  readonly floor: number;
}

type Place = (point: Vec3) => Placed;

const placedOn = (ground: Ground): Place => (point) => {
  const up = normalize(point);
  return { point, up, height: length(point), floor: ground.under(up).radius };
};

function placedAloft(ground: Ground): Place {
  const onGround = placedOn(ground);
  let known: Placed | undefined;
  return (point) => {
    const isAloft = known && length(point) - known.floor > ALOFT.above && distanceBetween(point, known.point) < ALOFT.moved;
    if (known && isAloft) return { point, up: normalize(point), height: length(point), floor: known.floor };
    known = onGround(point);
    return known;
  };
}

const sunkBy = ({ floor, height }: Placed): number => floor - height;

export function outOfWalls(point: Vec3, body: Vec3, place: Place): Placed {
  let moved = place(point);
  if (sunkBy(moved) <= STEP_UP) return moved;
  const back = tangentPart(sub(body, point), moved.up);
  const reach = length(back);
  for (let retreat = 1; retreat <= WALLS.retreats && sunkBy(moved) > STEP_UP && reach > 0; retreat++) {
    moved = place(add(point, scale(back, Math.min(1, (retreat * WALLS.retreatBy) / reach))));
  }
  return moved;
}

function onOrAbove(point: Vec3, ground: Ground, radius: number): Vec3 {
  const up = normalize(point);
  return scale(up, Math.max(length(point), ground.under(up).radius + radius));
}

function collide(previous: BodyPose, predicted: MutablePose, ground: Ground, placeOf: Readonly<Record<Joint, Place>>, approachOf: (joint: Joint) => number): Contact[] {
  return JOINTS.flatMap((joint) => {
    const { point, up, height, floor: bare } = outOfWalls(predicted[joint], predicted.pelvis, placeOf[joint]);
    predicted[joint] = point;
    const floor = bare + CONTACT_RADIUS[joint];
    if (height >= floor) return [];
    const depth = floor - height;
    const lifted = scale(up, floor);
    const slide = tangentPart(sub(lifted, previous[joint]), up);
    const distance = length(slide);
    const grip = distance > 0 ? Math.min(1, (RAGDOLL.friction * depth) / distance) : 0;
    predicted[joint] = onOrAbove(sub(lifted, scale(slide, grip)), ground, CONTACT_RADIUS[joint]);
    return [{ joint, approach: approachOf(joint) }];
  });
}

export function liftedClearOfGround(pose: BodyPose, ground: Ground): BodyPose {
  const place = placedOn(ground);
  const clear = Object.fromEntries(JOINTS.map((joint) => [joint, outOfWalls(pose[joint], pose.pelvis, place)])) as Record<Joint, Placed>;
  const sunk = Math.max(0, ...CARRIES_THE_BODY.map((joint) => sunkBy(clear[joint])));
  const lift = scale(normalize(pose.pelvis), sunk);
  return mapJoints((joint) => (sunk === 0 && sunkBy(clear[joint]) <= 0 ? clear[joint].point : onOrAbove(add(clear[joint].point, lift), ground, 0)));
}

function carriedWith(from: BodyPose, to: BodyPose): { readonly point: (point: Vec3) => Vec3; readonly direction: (vector: Vec3) => Vec3 } {
  const [before, after] = [frameOf(from, 'pelvis'), frameOf(to, 'pelvis')];
  const direction = (vector: Vec3): Vec3 => toWorld(after, toLocal(before, vector));
  return { direction, point: (point) => add(to.pelvis, direction(sub(point, from.pelvis))) };
}

function carried(state: RagdollState, from: BodyPose, to: BodyPose): { readonly state: RagdollState; readonly from: BodyPose } {
  const carry = carriedWith(from, to);
  return {
    state: { ...state, pose: mapJoints((joint) => carry.point(state.pose[joint])), velocity: mapJoints((joint) => carry.direction(state.velocity[joint])) },
    from: mapJoints((joint) => carry.point(from[joint])),
  };
}

export function stepRagdoll(loose: RagdollState, start: BodyPose, to: BodyPose, seconds: number, ground: Ground, wholeBodyMoves = false): RagdollStep {
  const { state, from } = wholeBodyMoves ? carried(loose, start, to) : { state: loose, from: start };
  const h = seconds / RAGDOLL.substeps;
  const pull = Object.fromEntries(JOINTS.map((joint) => [joint, 1 - Math.exp(-MUSCLE[joint] * h)])) as Record<Joint, number>;
  const keep = Math.exp(-RAGDOLL.damping * h);
  let pose: MutablePose = mapJoints((joint) => state.pose[joint]);
  let velocity: MutablePose = mapJoints((joint) => state.velocity[joint]);
  const placeOf = Object.fromEntries(JOINTS.map((joint) => [joint, placedAloft(ground)])) as Record<Joint, Place>;
  const strongest = new Map<Joint, number>();

  for (let substep = 1; substep <= RAGDOLL.substeps; substep++) {
    const blend = substep / RAGDOLL.substeps;
    const predicted = mapJoints((joint) => {
      const fall = scale(normalize(pose[joint]), -GRAVITY * h * h);
      const free = add(add(pose[joint], scale(velocity[joint], h)), fall);
      return mix(free, mix(from[joint], to[joint], blend), pull[joint]);
    });
    const before = pose;
    for (let i = 0; i < RAGDOLL.iterations; i++) {
      solveBones(predicted);
      enforceLimits(predicted, true);
      const contacts = collide(before, predicted, ground, placeOf, (joint) => -dot(velocity[joint], normalize(before[joint])));
      contacts.forEach((contact) => strongest.set(contact.joint, Math.max(strongest.get(contact.joint) ?? 0, contact.approach)));
    }
    velocity = mapJoints((joint) => scale(sub(predicted[joint], before[joint]), keep / h));
    pose = predicted;
  }

  const touching = new Set(strongest.keys());
  const impacts = [...strongest]
    .filter(([joint, speed]) => !state.touching.has(joint) && speed > RAGDOLL.impactThreshold)
    .map(([joint, speed]) => ({ joint, position: pose[joint], speed }));
  return { state: { pose, velocity, touching }, impacts };
}
