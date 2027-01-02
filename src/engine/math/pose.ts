/** @central Where a solid thing is, how it is turned and how large it is, and the ways to place points with it, ride one pose on another and glide between two. */
import { quaternionFromMatrix, rotateByQuaternion, type Quaternion } from './dual-quaternion.ts';
import { blendedTurn, joined, turnAbout, undone } from './quaternion.ts';
import { add, cross, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from './vec3.ts';

export interface Pose {
  readonly at: Vec3;
  readonly turn: Quaternion;
  readonly size: number;
}

export function facingTurn(nose: Vec3, up: Vec3): Quaternion {
  const ahead = normalize(nose);
  const top = normalize(tangentPart(up, ahead));
  return quaternionFromMatrix([...cross(top, ahead), ...top, ...ahead]);
}

export const placedBy = ({ at, turn, size }: Pose, local: Vec3): Vec3 => add(at, rotateByQuaternion(turn, scale(local, size)));

export const foundIn = ({ at, turn, size }: Pose, point: Vec3): Vec3 => scale(rotateByQuaternion(undone(turn), sub(point, at)), 1 / size);

export const swungAbout = ({ at, turn, size }: Pose, pivot: Vec3, axis: Vec3, angle: number): Pose => ({ at: add(pivot, rotateAround(sub(at, pivot), axis, angle)), turn: joined(turnAbout(axis, angle), turn), size });

export const riding = (carrier: Pose, { at, turn, size }: Pose): Pose => ({ at: placedBy(carrier, at), turn: joined(carrier.turn, turn), size: carrier.size * size });

export const poseBetween = (from: Pose, to: Pose, share: number): Pose => ({ at: mix(from.at, to.at, share), turn: blendedTurn([from.turn, to.turn], [1 - share, share]), size: from.size + (to.size - from.size) * share });
