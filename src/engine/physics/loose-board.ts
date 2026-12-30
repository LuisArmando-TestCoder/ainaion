/** @central One loose board: what it is to the rigid bodies, and how a foot that comes along shoves it. LOOSE_BOARD says how heavy it is, how the air and the ground slow it, and after how long it is laid down even if it never quite lies still. A foot takes a board by its length and never rolls it about its own grain, which would whirl it. How it falls, turns and strikes is the business of physics/rigid. */
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { undone } from '../math/quaternion.ts';
import { add, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { FloorAt } from './entering.ts';
import { box, type BodyPlan, type RigidMotion, type RigidPose } from './rigid/index.ts';
import { MATTERS, type RigidLayer } from './rigid-bodies.ts';
import { landOfFloor } from './rigid-land.ts';

export const LOOSE_BOARD = {
  density: 520,
  drag: { through: 0.12, turning: 0.9, touching: 2.2 },
  longest: 14,
} as const;

export interface FootSwing {
  readonly from: Vec3;
  readonly velocity: Vec3;
  readonly radius: number;
}

export interface Shoved {
  readonly at: Vec3;
  readonly toward: Vec3;
  readonly speed: number;
}

export const BOARD_SHOVE = { slowest: 0.35, keeps: 0.85, lifts: 0.22 } as const;

export const boardPlan = (motion: RigidMotion, half: Vec3, floorAt: FloorAt): BodyPlan<RigidLayer> => ({
  ...motion,
  motion: 'dynamic',
  layer: 'debris',
  matter: MATTERS.board,
  parts: [box(half)],
  kilograms: 8 * half[0] * half[1] * half[2] * LOOSE_BOARD.density,
  drag: LOOSE_BOARD.drag,
  land: landOfFloor(floorAt),
});

export function shoveOn({ at, turn }: RigidPose, half: Vec3, { from, velocity, radius }: FootSwing): Shoved | null {
  const local = rotateByQuaternion(undone(turn), sub(from, at));
  const nearest = local.map((value, axis) => Math.max(-half[axis]!, Math.min(half[axis]!, value))) as unknown as Vec3;
  if (length(sub(local, nearest)) > radius) return null;
  const up = normalize(at);
  const flat = tangentPart(velocity, up);
  const pace = length(flat);
  if (pace < BOARD_SHOVE.slowest) return null;
  const onItsLength = nearest.map((value, axis) => (half[axis] === Math.max(...half) ? value : 0)) as unknown as Vec3;
  return { at: add(at, rotateByQuaternion(turn, onItsLength)), toward: normalize(add(scale(flat, 1 / pace), scale(up, BOARD_SHOVE.lifts))), speed: pace * BOARD_SHOVE.keeps };
}
