/** @central What people need to know of doors between two places, and nothing of what a door is. Whoever stands in a doorway stands at its other end too: `there` carries a place to the other end, `back` brings it home, and `isThere` says whether a carried place has come out. The world hands in the gates at a place, so neither the smoothing nor the rule that keeps people apart knows a portal. */
import type { BodyPose } from '../body/anatomy.ts';
import type { HandsPose } from '../body/hands.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { normalize, type Vec3 } from '../math/vec3.ts';
import type { SharedBoard, Turn } from './belongings-wire.ts';
import type { Person } from './person-wire.ts';

export interface Carriage {
  readonly point: (place: Vec3) => Vec3;
  readonly direction: (direction: Vec3) => Vec3;
}

export interface Gate {
  readonly there: Carriage;
  readonly back: Carriage;
  readonly isThere: (place: Vec3) => boolean;
}

export type GatesAt = (place: Vec3) => readonly Gate[];

export const NO_GATES: GatesAt = () => [];

const carriedHands = ({ L, R }: HandsPose, { direction }: Carriage): HandsPose => ({ L: { ...L, palm: direction(L.palm) }, R: { ...R, palm: direction(R.palm) } });

function carriedBoard({ at, turn }: SharedBoard, { point, direction }: Carriage): SharedBoard {
  const long = Math.hypot(...turn);
  const unit = turn.map((part) => part / long) as unknown as Turn;
  const axis = (along: Vec3): Vec3 => normalize(direction(rotateByQuaternion(unit, along)));
  const [x, y, z, w] = turnToBasis(axis([1, 0, 0]), axis([0, 1, 0]), axis([0, 0, 1]));
  return { at: point(at), turn: [x * long, y * long, z * long, w * long] };
}

export function carriedPerson<Somebody extends Pick<Person, 'pose' | 'hands' | 'forward' | 'board'>>(person: Somebody, carriage: Carriage): Somebody {
  const pose = Object.fromEntries(Object.entries(person.pose).map(([joint, at]) => [joint, carriage.point(at)])) as unknown as BodyPose;
  return { ...person, pose, hands: carriedHands(person.hands, carriage), forward: carriage.direction(person.forward), ...(person.board && { board: carriedBoard(person.board, carriage) }) };
}
