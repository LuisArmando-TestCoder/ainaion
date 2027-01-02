import type { BodyPose, Joint } from '../body/anatomy.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { normalize, type Vec3 } from '../math/vec3.ts';
import { crossingOf } from '../world/portal-crossing.ts';
import { passageThrough, type Crossing, type Passage, type PortalPair } from '../world/portal.ts';
import type { RagdollState } from './ragdoll.ts';
import type { FootHold, Placement, TurnState } from './turning.ts';
import type { WalkerState } from './walker.ts';

export interface Arrival {
  readonly crossing: Crossing;
  readonly passage: Passage;
}

export function arrivalBeyond(pair: PortalPair | null, before: Vec3, walker: WalkerState): Arrival | null {
  const crossing = pair && crossingOf(pair, before, walker.position);
  return crossing ? { crossing, passage: passageThrough(crossing.entry, crossing.exit) } : null;
}

type Carry = (vector: Vec3) => Vec3;

function carriedRecord<Key extends string>(record: Readonly<Record<Key, Vec3>>, carry: Carry): Record<Key, Vec3> {
  return Object.fromEntries((Object.entries(record) as [Key, Vec3][]).map(([key, vector]) => [key, carry(vector)])) as Record<Key, Vec3>;
}

export function carriedPose(pose: BodyPose, passage: Passage): BodyPose {
  return carriedRecord<Joint>(pose, passage.point);
}

export function carriedTurning(turn: Quaternion, passage: Passage): Quaternion {
  const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) => normalize(passage.direction(rotateByQuaternion(turn, axis)))) as [Vec3, Vec3, Vec3];
  return turnToBasis(x, y, z);
}

export function carriedWalker(walker: WalkerState, passage: Passage): WalkerState {
  const ledge = walker.ledge && { ...walker.ledge, from: passage.point(walker.ledge.from), to: passage.point(walker.ledge.to), over: walker.ledge.over };
  const hold = walker.hold && { ...walker.hold, edge: passage.point(walker.hold.edge), grips: { L: passage.point(walker.hold.grips.L), R: passage.point(walker.hold.grips.R) } };
  return { ...walker, position: passage.point(walker.position), forward: normalize(passage.direction(walker.forward)), ledge, hold };
}

function carriedPlacement(placement: Placement, passage: Passage): Placement {
  return { ankle: passage.point(placement.ankle), toe: passage.point(placement.toe), facing: passage.direction(placement.facing) };
}

function carriedFoot(foot: FootHold, passage: Passage): FootHold {
  return { ...foot, planted: carriedPlacement(foot.planted, passage), shown: carriedPlacement(foot.shown, passage), from: carriedPlacement(foot.from, passage), releaseOffset: passage.direction(foot.releaseOffset) };
}

export function carriedTurn(turning: TurnState, passage: Passage): TurnState {
  return { facing: carriedRecord(turning.facing, passage.direction), feet: { L: carriedFoot(turning.feet.L, passage), R: carriedFoot(turning.feet.R, passage) }, crouch: turning.crouch, gaze: turning.gaze, turned: turning.turned };
}

export function carriedRagdoll(ragdoll: RagdollState, passage: Passage): RagdollState {
  return { pose: carriedPose(ragdoll.pose, passage), velocity: carriedRecord<Joint>(ragdoll.velocity, passage.direction), touching: ragdoll.touching };
}
